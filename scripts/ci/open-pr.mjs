// Opens the PR on the agent's behalf (with a GitHub App token, so the PR
// triggers the review workflow). The agent only writes `.auto/*` files.
import { execFileSync } from "node:child_process"
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs"
import { tmpdir } from "node:os"
import path from "node:path"
import { formatAutoMeta } from "../../lib/auto-meta.mjs"
import { gh, isMain, isPublishableBranch, repo, setOutput } from "./lib.mjs"

/**
 * Always appends the workflow's auto-meta marker. The last marker wins, so it
 * overrides any marker the agent or the template wrote.
 * @param {string} body
 * @param {{ trigger: string; source?: string; issue?: number; title: string }} ctx
 * @returns {string}
 */
export function normalizePrBody(body, ctx) {
  let out = body ?? ""
  if (!/^##\s+Release notes\b/im.test(out)) {
    out = `## Release notes\n- ${ctx.title}\n\n${out}`
  }
  const meta = { trigger: ctx.trigger }
  if (ctx.source) meta.source = ctx.source
  if (ctx.issue !== undefined) meta.issue = ctx.issue
  out = `${out.trimEnd()}\n\n${formatAutoMeta(meta)}`
  if (
    ctx.issue !== undefined &&
    !new RegExp(`\\bFixes #${ctx.issue}\\b`, "i").test(out)
  ) {
    out = `${out.trimEnd()}\n\nFixes #${ctx.issue}`
  }
  return out
}

/**
 * Point markdown image targets `screenshots/<file>` at `rawBase/<file>`.
 * @param {string} body
 * @param {string} rawBase
 * @returns {string}
 */
export function rewriteScreenshotLinks(body, rawBase) {
  return body.replace(
    /\]\(\s*\.?\/?screenshots\/([^)\s]+)\s*\)/g,
    `](${rawBase}/$1)`
  )
}

/**
 * @param {{ trigger: string; source?: string }} ctx
 * @returns {string[]}
 */
export function prLabels(ctx) {
  return [
    `trigger:${ctx.trigger}`,
    ...(ctx.source ? [`source:${ctx.source}`] : []),
  ]
}

/**
 * The App token can push anywhere, so only `auto/*` branches may be published.
 * @param {string | undefined} branch
 */
export function assertPublishableBranch(branch) {
  if (!isPublishableBranch(branch)) {
    throw new Error(
      `refusing to publish branch "${branch ?? ""}": it must start with auto/`
    )
  }
}

/**
 * A leftover remote branch (e.g. from a closed PR) must not wedge the run:
 * suffix the run id, or a timestamp when it is unset.
 * @param {string} branch
 * @param {boolean} exists the branch already exists on origin
 * @param {string | undefined} runId GITHUB_RUN_ID
 * @param {number} [now] epoch ms, used when runId is unset
 * @returns {string}
 */
export function uniqueBranchName(branch, exists, runId, now = Date.now()) {
  if (!exists) return branch
  return `${branch}-${runId && String(runId).trim() ? String(runId).trim() : now}`
}

/** @param {string[]} args @param {string} [cwd] */
function git(args, cwd) {
  return execFileSync("git", args, {
    encoding: "utf8",
    cwd,
    stdio: ["ignore", "pipe", "inherit"],
  }).trim()
}

const SCREENSHOT_ATTEMPTS = 3

/**
 * Publish screenshots to the orphan `screenshots` branch under `<branch>/`.
 * Works in a temporary linked worktree. Retries on non-fast-forward rejections
 * (concurrent agent runs): fetch, reset onto origin/screenshots, re-copy,
 * commit, push. Commits and pushes only when something changed. Throws after
 * the final failed attempt.
 * @param {string} branch
 * @param {string[]} files
 * @param {{ cwd?: string }} [opts] cwd of the repository checkout
 */
export function publishScreenshots(branch, files, opts = {}) {
  const cwd = opts.cwd
  const dir = mkdtempSync(path.join(tmpdir(), "screenshots-"))
  try {
    git(["worktree", "add", "--detach", dir, "HEAD"], cwd)
    let lastError
    for (let attempt = 1; attempt <= SCREENSHOT_ATTEMPTS; attempt++) {
      try {
        const exists =
          git(["ls-remote", "--heads", "origin", "screenshots"], cwd) !== ""
        if (exists) {
          // Explicit ref: FETCH_HEAD is per-worktree and invisible to `dir`.
          git(
            ["fetch", "origin", "+screenshots:refs/remotes/origin/screenshots"],
            cwd
          )
          git(
            ["checkout", "-f", "-B", "screenshots", "origin/screenshots"],
            dir
          )
        } else {
          git(["switch", "--orphan", "screenshots"], dir)
        }
        const target = path.join(dir, branch)
        mkdirSync(target, { recursive: true })
        for (const f of files) {
          copyFileSync(f, path.join(target, path.basename(f)))
        }
        git(["add", "--", branch], dir)
        // Identical screenshots (e.g. a re-run): nothing to commit or push.
        let changed = true
        try {
          git(["diff", "--cached", "--quiet"], dir)
          changed = false
        } catch {
          // exit 1 means staged changes exist
        }
        if (!changed && exists) return
        git(
          [
            "-c",
            "user.name=github-actions[bot]",
            "-c",
            "user.email=41898282+github-actions[bot]@users.noreply.github.com",
            "commit",
            "-m",
            `screenshots for ${branch}`,
          ],
          dir
        )
        git(["push", "origin", "screenshots"], dir)
        return
      } catch (err) {
        lastError = err
        console.warn(`screenshots publish attempt ${attempt} failed`)
      }
    }
    throw lastError
  } finally {
    try {
      git(["worktree", "remove", "--force", dir], cwd)
    } catch {
      rmSync(dir, { recursive: true, force: true })
    }
  }
}

/**
 * Publish screenshots without ever blocking the PR.
 * @returns {string | null} raw base URL, or null when publishing failed
 */
function tryPublishScreenshots(branch, files) {
  try {
    publishScreenshots(branch, files)
    return `https://raw.githubusercontent.com/${repo()}/screenshots/${branch}`
  } catch (err) {
    console.log(
      `::warning::screenshot publishing failed, opening PR without images: ${String(err?.message ?? err).replace(/\r?\n/g, " ")}`
    )
    return null
  }
}

function main() {
  const ahead = parseInt(git(["rev-list", "--count", "origin/main..HEAD"]), 10)
  if (!ahead) {
    setOutput("opened", "false")
    return
  }
  assertPublishableBranch(process.env.BRANCH)
  const exists =
    git([
      "ls-remote",
      "--heads",
      "origin",
      `refs/heads/${process.env.BRANCH}`,
    ]) !== ""
  const branch = uniqueBranchName(
    process.env.BRANCH,
    exists,
    process.env.GITHUB_RUN_ID
  )
  assertPublishableBranch(branch)
  if (branch !== process.env.BRANCH) {
    console.log(
      `::notice::branch ${process.env.BRANCH} already exists on origin; publishing as ${branch}`
    )
  }

  const read = (p) => (existsSync(p) ? readFileSync(p, "utf8").trim() : "")
  const title = read(".auto/pr-title.txt") || git(["log", "-1", "--pretty=%s"])
  let body = read(".auto/pr-body.md")

  const shotDir = ".auto/screenshots"
  const shots = existsSync(shotDir)
    ? readdirSync(shotDir)
        .filter((f) => f.toLowerCase().endsWith(".png"))
        .map((f) => path.join(shotDir, f))
    : []
  if (shots.length) {
    const rawBase = tryPublishScreenshots(branch, shots)
    if (rawBase) body = rewriteScreenshotLinks(body, rawBase)
  }

  const ctx = {
    trigger: process.env.PR_TRIGGER,
    source: process.env.PR_SOURCE || undefined,
    issue: process.env.PR_ISSUE
      ? parseInt(process.env.PR_ISSUE, 10)
      : undefined,
    title,
  }
  body = normalizePrBody(body, ctx)

  git(["push", "-u", "origin", `HEAD:${branch}`])

  const tmp = mkdtempSync(path.join(tmpdir(), "pr-body-"))
  try {
    const bodyFile = path.join(tmp, "body.md")
    writeFileSync(bodyFile, body)
    const args = [
      "pr",
      "create",
      "--base",
      "main",
      "--head",
      branch,
      "--title",
      title,
      "--body-file",
      bodyFile,
    ]
    for (const l of prLabels(ctx)) args.push("--label", l)
    const url = gh(args).split(/\r?\n/).at(-1)
    const number = url.match(/\/pull\/(\d+)/)?.[1]
    if (!number) {
      throw new Error(`could not parse PR number from gh output: ${url}`)
    }
    setOutput("opened", "true")
    setOutput("pr", number)
  } finally {
    rmSync(tmp, { recursive: true, force: true })
  }
}

if (isMain(import.meta.url)) main()
