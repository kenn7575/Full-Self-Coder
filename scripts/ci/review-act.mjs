// Merge gate: turn the review agent's verdict into merge / fix-issue /
// needs-human / nothing. Protected paths never auto-merge.
import { readFileSync } from "node:fs"
import { formatAutoMeta, parseAutoMeta } from "../../lib/auto-meta.mjs"
import { gh, isMain, repo, sameLogin, setOutput } from "./lib.mjs"

/**
 * Parse and validate the protected-path list. Throws (fails closed) on
 * anything but a non-empty array of non-empty strings.
 * @param {string} text JSON text of `.github/protected-paths.json`
 * @returns {string[]}
 */
export function parseProtectedPaths(text) {
  const value = JSON.parse(text)
  if (
    !Array.isArray(value) ||
    value.length === 0 ||
    !value.every((p) => typeof p === "string" && p.trim() !== "")
  ) {
    throw new Error(
      "protected-paths.json must be a non-empty array of non-empty strings"
    )
  }
  return value
}

/**
 * Single source of truth, read relative to this file. The act job runs this
 * script from a checkout of `main`, so a PR cannot change the list it is
 * judged by.
 */
export const PROTECTED_PATHS = parseProtectedPaths(
  readFileSync(
    new URL("../../.github/protected-paths.json", import.meta.url),
    "utf8"
  )
)

/**
 * @typedef {{ severity: "blocker" | "major" | "minor"; file: string; line?: number; title: string; detail: string; fix_hint?: string }} Finding
 * @typedef {{ verdict: "approve" | "request_changes"; summary: string; findings: Finding[] }} Verdict
 */

/**
 * Entries ending in `/` are directory prefixes; others match exactly.
 * @param {string} file
 * @param {string[]} [list]
 * @returns {boolean}
 */
export function isProtectedPath(file, list = PROTECTED_PATHS) {
  return list.some((p) => (p.endsWith("/") ? file.startsWith(p) : file === p))
}

/**
 * @param {string[]} files
 * @param {string[]} [list]
 * @returns {boolean}
 */
export function touchesProtectedPath(files, list = PROTECTED_PATHS) {
  return files.some((f) => isProtectedPath(f, list))
}

/**
 * @param {{ verdict: Verdict | null; checksPassed: boolean; mergeable: boolean | null; isBotPr: boolean; touchesProtected: boolean; priorRounds: number; maxRounds?: number; reviewFailed?: boolean }} i
 * @returns {{ action: "merge" | "fix-issue" | "needs-human" | "comment-only" | "none"; source?: "review" | "ci" }}
 */
export function decideReviewAction(i) {
  if (!i.isBotPr) return { action: "comment-only" }
  if (i.touchesProtected) return { action: "needs-human" }
  if (i.reviewFailed) return { action: "needs-human" }
  if (i.verdict === null && i.checksPassed) return { action: "none" }
  const ciProblem = !i.checksPassed || i.mergeable === false
  const problem = ciProblem || i.verdict?.verdict === "request_changes"
  if (problem) {
    if (i.priorRounds >= (i.maxRounds ?? 3)) return { action: "needs-human" }
    return { action: "fix-issue", source: ciProblem ? "ci" : "review" }
  }
  // Fail closed: only an explicit approve merges.
  if (i.verdict?.verdict === "approve") return { action: "merge" }
  return { action: "none" }
}

/**
 * A newer push replaced the commit this run reviewed. Fails closed when the
 * run's head SHA is missing.
 * @param {string | undefined} headRefOid current PR head
 * @param {string | undefined} headSha head SHA the workflow run was triggered for
 * @returns {boolean}
 */
export function isSuperseded(headRefOid, headSha) {
  if (!headSha || !headSha.trim()) return true
  return headRefOid !== headSha
}

/**
 * Auto-merge armed on an older commit must not survive a decision that is not
 * a merge. Superseded runs and non-bot PRs leave it alone.
 * @param {string} action
 * @param {boolean} isBotPr
 * @returns {boolean}
 */
export function shouldDisarmAutoMerge(action, isBotPr) {
  return (
    isBotPr &&
    (action === "fix-issue" || action === "needs-human" || action === "none")
  )
}

/** The pulls files API returns at most this many files. */
export const MAX_PR_FILES = 3000

/**
 * Paths to check against PROTECTED_PATHS: current names plus rename sources.
 * @param {{ filename: string; previous_filename?: string }[]} files
 * @returns {{ paths: string[]; truncated: boolean }} truncated when the API may have hidden files
 */
export function collectPaths(files) {
  const paths = []
  for (const f of files) {
    paths.push(f.filename)
    if (f.previous_filename) paths.push(f.previous_filename)
  }
  return { paths, truncated: files.length >= MAX_PR_FILES }
}

/**
 * @param {{ pr: number; round: number; source: "review" | "ci"; verdict: Verdict | null; checksPassed: boolean; mergeable: boolean | null; runUrl: string }} i
 * @returns {{ title: string; body: string; labels: string[] }}
 */
export function buildFixIssue(i) {
  const parts = [`Fix needed on PR #${i.pr} (round ${i.round}).`]
  if (!i.checksPassed) parts.push(`checks failed: see ${i.runUrl}`)
  if (i.mergeable === false) {
    parts.push("merge conflict with main: rebase onto main")
  }
  if (i.verdict?.verdict === "request_changes") {
    parts.push(`Review summary: ${i.verdict.summary}`)
    for (const f of i.verdict.findings ?? []) {
      const loc = f.line ? `${f.file}:${f.line}` : f.file
      let line = `- [${f.severity}] ${loc} ${f.title}: ${f.detail}`
      if (f.fix_hint) line += ` (hint: ${f.fix_hint})`
      parts.push(line)
    }
  }
  parts.push(formatAutoMeta({ source: i.source, pr: i.pr, round: i.round }))
  return {
    title: `[${i.source}] PR #${i.pr} round ${i.round}`,
    body: parts.join("\n\n"),
    labels: ["auto-fix", `source:${i.source}`],
  }
}

/**
 * @param {{ touchesProtected: boolean; protectedFiles: string[]; priorRounds: number; maxRounds: number; reviewFailed?: boolean }} i
 * @returns {string}
 */
export function buildNeedsHumanComment(i) {
  if (i.touchesProtected) {
    return `Needs a human: this PR touches protected paths, which never auto-merge:\n${i.protectedFiles.map((f) => `- ${f}`).join("\n")}`
  }
  if (i.reviewFailed) {
    return "Needs a human: the automated review failed or was cancelled, so there is no verdict to act on."
  }
  if (i.priorRounds >= i.maxRounds) {
    return `Needs a human: the round cap (${i.maxRounds} automated fix rounds) was reached and the review still found unresolved problems.`
  }
  return "Needs a human: the review found unresolved problems."
}

/**
 * Comment for a merge that failed while the head did not move. The message is
 * single-lined, fenced and truncated so it cannot break the markdown.
 * @param {unknown} err
 * @returns {string}
 */
export function buildMergeFailedComment(err) {
  const raw = err instanceof Error ? err.message : String(err ?? "")
  const message =
    raw.replace(/`/g, "'").replace(/\s+/g, " ").trim().slice(0, 1000) ||
    "(no error message)"
  return `Needs a human: the review approved this PR but approving or arming the merge failed, so it was not merged.\n\n\`\`\`\n${message}\n\`\`\``
}

/**
 * @param {string | undefined} value gh `mergeable` field
 * @returns {boolean | null}
 */
export function mapMergeable(value) {
  if (value === "MERGEABLE") return true
  if (value === "CONFLICTING") return false
  return null
}

/**
 * @param {string | undefined} raw STRUCTURED_OUTPUT
 * @returns {Verdict | null} null when empty, invalid JSON, or lacking `verdict`
 */
export function parseVerdict(raw) {
  if (!raw || !raw.trim()) return null
  try {
    const value = JSON.parse(raw)
    if (
      value &&
      typeof value === "object" &&
      (value.verdict === "approve" || value.verdict === "request_changes")
    ) {
      return value
    }
    return null
  } catch {
    return null
  }
}

/**
 * Count earlier review/ci fix issues for a PR. Pull requests are excluded
 * (the issues API returns them too).
 * @param {{ body?: string | null; pull_request?: unknown }[]} issues
 * @param {number} pr
 * @returns {number}
 */
export function countPriorRounds(issues, pr) {
  return issues.filter((issue) => {
    if (issue.pull_request) return false
    const meta = parseAutoMeta(issue.body)
    return (
      meta !== null &&
      meta.pr === pr &&
      (meta.source === "review" || meta.source === "ci")
    )
  }).length
}

function main() {
  const pr = Number(process.env.PR_NUMBER)
  const raw = process.env.STRUCTURED_OUTPUT
  const verdict = parseVerdict(raw)
  if (raw?.trim() && verdict === null) {
    console.log(
      "::warning::STRUCTURED_OUTPUT was non-empty but not a usable verdict"
    )
  }
  const checksPassed = process.env.CHECKS_RESULT === "success"

  const view = JSON.parse(
    gh([
      "pr",
      "view",
      String(pr),
      "--json",
      "author,mergeable,headRefName,headRefOid",
    ])
  )
  const headSha = process.env.HEAD_SHA
  if (isSuperseded(view.headRefOid, headSha)) {
    console.log(
      `PR #${pr} head ${view.headRefOid} differs from run head ${headSha || "(unset)"}: superseded, doing nothing`
    )
    setOutput("action", "superseded")
    return
  }
  const reviewFailed =
    process.env.REVIEW_RESULT === "failure" ||
    process.env.REVIEW_RESULT === "cancelled"
  const files = gh([
    "api",
    `repos/${repo()}/pulls/${pr}/files`,
    "--paginate",
    "--jq",
    ".[] | {filename, previous_filename}",
  ])
    .split("\n")
    .filter(Boolean)
    .map((line) => JSON.parse(line))
  const { paths, truncated } = collectPaths(files)
  const protectedFiles = paths.filter((p) => isProtectedPath(p))
  if (truncated) {
    protectedFiles.push(`(file list may be truncated at ${MAX_PR_FILES} files)`)
  }
  const isBotPr =
    sameLogin(view.author?.login, process.env.BOT_LOGIN) &&
    String(view.headRefName).startsWith("auto/")

  const issues = JSON.parse(
    gh(["api", `repos/${repo()}/issues?state=all&labels=auto-fix&per_page=100`])
  )
  const priorRounds = countPriorRounds(issues, pr)
  const maxRounds = 3
  const mergeable = mapMergeable(view.mergeable)

  const decision = decideReviewAction({
    verdict,
    checksPassed,
    mergeable,
    isBotPr,
    touchesProtected: protectedFiles.length > 0,
    priorRounds,
    maxRounds,
    reviewFailed,
  })

  if (shouldDisarmAutoMerge(decision.action, isBotPr)) {
    // An earlier approve may have armed auto-merge on an older commit.
    try {
      ghWith(process.env.GH_TOKEN, [
        "pr",
        "merge",
        String(pr),
        "--disable-auto",
      ])
    } catch (err) {
      console.log(
        `::warning::could not disable auto-merge (likely not enabled): ${err instanceof Error ? err.message : err}`
      )
    }
  }

  if (decision.action === "merge") {
    try {
      approveAndMerge(pr, headSha)
    } catch (err) {
      const now = JSON.parse(
        gh(["pr", "view", String(pr), "--json", "headRefOid"])
      ).headRefOid
      if (isSuperseded(now, headSha)) {
        console.log("::warning::superseded during merge")
        setOutput("action", "superseded")
        return
      }
      // Head did not move: a real failure. Escalate so the PR does not stall.
      const comment = buildMergeFailedComment(err)
      console.log("::error::approve/merge failed; labelling needs-human")
      console.log(comment)
      gh(["pr", "edit", String(pr), "--add-label", "needs-human"])
      gh(["pr", "comment", String(pr), "--body-file", "-"], { input: comment })
      setOutput("action", "needs-human")
      process.exitCode = 1
      return
    }
  } else if (decision.action === "fix-issue") {
    const runUrl = `${process.env.GITHUB_SERVER_URL}/${repo()}/actions/runs/${process.env.GITHUB_RUN_ID}`
    const issue = buildFixIssue({
      pr,
      round: priorRounds + 1,
      source: decision.source,
      verdict,
      checksPassed,
      mergeable,
      runUrl,
    })
    ghWith(
      process.env.GH_TOKEN,
      [
        "issue",
        "create",
        "--title",
        issue.title,
        "--body-file",
        "-",
        ...issue.labels.flatMap((l) => ["--label", l]),
      ],
      issue.body
    )
  } else if (decision.action === "needs-human") {
    gh(["pr", "edit", String(pr), "--add-label", "needs-human"])
    gh(["pr", "comment", String(pr), "--body-file", "-"], {
      input: buildNeedsHumanComment({
        touchesProtected: protectedFiles.length > 0,
        protectedFiles,
        priorRounds,
        maxRounds,
        reviewFailed,
      }),
    })
  }
  setOutput("action", decision.action)
}

/**
 * Approve pinned to the reviewed commit, then merge pinned to it.
 * @param {number} pr
 * @param {string | undefined} headSha
 */
function approveAndMerge(pr, headSha) {
  ghWith(process.env.GH_ACTIONS_TOKEN, [
    "api",
    "-X",
    "POST",
    `repos/${repo()}/pulls/${pr}/reviews`,
    "-f",
    "event=APPROVE",
    "-f",
    `commit_id=${headSha}`,
  ])
  ghWith(process.env.GH_TOKEN, [
    "pr",
    "merge",
    String(pr),
    "--auto",
    "--squash",
    "--delete-branch",
    "--match-head-commit",
    String(headSha),
  ])
}

/**
 * Run gh with a specific token (lib `gh` always uses process.env, so swap
 * GH_TOKEN for the duration of the call).
 * @param {string | undefined} token
 * @param {string[]} args
 * @param {string} [input]
 */
function ghWith(token, args, input) {
  if (!token) throw new Error("missing GitHub token for this gh call")
  const saved = process.env.GH_TOKEN
  process.env.GH_TOKEN = token
  try {
    return gh(args, { input })
  } finally {
    if (saved === undefined) delete process.env.GH_TOKEN
    else process.env.GH_TOKEN = saved
  }
}

if (isMain(import.meta.url)) main()
