// Decide whether an auto-fix issue may be worked on, and how (PR branch or new).
import { readFileSync } from "node:fs"
import { parseAutoMeta } from "../../lib/auto-meta.mjs"
import {
  gh,
  isMain,
  isPublishableBranch,
  sameLogin,
  setOutput,
} from "./lib.mjs"

/**
 * The repo is public, so only issues from the pipeline bot or the owner that
 * carry `auto-fix` (and not `needs-human`) are trusted.
 * @param {{ author: string; owner: string; botLogin: string; labels: string[] }} input
 * @returns {boolean}
 */
export function isTrustedIssue({ author, owner, botLogin, labels }) {
  if (!labels.includes("auto-fix") || labels.includes("needs-human")) {
    return false
  }
  return sameLogin(author, botLogin) || sameLogin(author, owner)
}

/**
 * @param {{ body: string; labels: string[] }} input
 * @returns {{ mode: "pr" | "standalone"; pr?: number; source: string; round?: number }}
 */
export function resolveFixMode({ body, labels }) {
  const meta = parseAutoMeta(body) ?? {}
  const labelSource = labels
    .find((l) => l.startsWith("source:"))
    ?.slice("source:".length)
  const source =
    (typeof meta.source === "string" && meta.source) || labelSource || "manual"
  const round = typeof meta.round === "number" ? meta.round : undefined
  if (typeof meta.pr === "number") {
    return { mode: "pr", pr: meta.pr, source, round }
  }
  return { mode: "standalone", source, round }
}

/**
 * pr mode switches to the PR's head branch and later pushes to it, so the
 * same rule as open-pr applies: only `auto/*` branches.
 * @param {number} pr
 * @param {string | undefined} branch PR headRefName
 * @returns {{ trusted: true } | { trusted: false; comment: string }}
 */
export function checkPrBranch(pr, branch) {
  if (isPublishableBranch(branch)) return { trusted: true }
  return {
    trusted: false,
    comment: `PR #${pr} is on branch \`${String(branch ?? "").replace(/`/g, "")}\`, which is not an \`auto/*\` branch, so the fix was not run. A human needs to handle this.`,
  }
}

/** @param {Record<string, string | undefined>} values */
function emit(values) {
  for (const [k, v] of Object.entries(values)) setOutput(k, v ?? "")
}

function main() {
  const event = JSON.parse(readFileSync(process.env.GITHUB_EVENT_PATH, "utf8"))
  const issue = event.issue
  const number = String(issue.number)
  const labels = (issue.labels ?? []).map((l) => l.name)

  const trusted = isTrustedIssue({
    author: issue.user?.login ?? "",
    owner: process.env.GITHUB_REPOSITORY_OWNER ?? "",
    botLogin: process.env.BOT_LOGIN ?? "",
    labels,
  })
  if (!trusted) return emit({ trusted: "false" })

  // The event payload is a snapshot; the issue may have been closed since
  // (e.g. the Sentry webhook closes race-duplicate issues).
  const live = JSON.parse(gh(["issue", "view", number, "--json", "state"]))
  if (live.state !== "OPEN") return emit({ trusted: "false" })

  const fix = resolveFixMode({ body: issue.body ?? "", labels })
  let prBranch = ""
  if (fix.mode === "pr") {
    const pr = JSON.parse(
      gh(["pr", "view", String(fix.pr), "--json", "headRefName,state"])
    )
    if (pr.state !== "OPEN") {
      gh(["issue", "comment", number, "--body-file", "-"], {
        input: `PR #${fix.pr} is no longer open, so this fix was skipped.`,
      })
      gh(["issue", "close", number, "--reason", "not planned"])
      return emit({ trusted: "false" })
    }
    const branchCheck = checkPrBranch(fix.pr, pr.headRefName)
    if (!branchCheck.trusted) {
      gh(["issue", "comment", number, "--body-file", "-"], {
        input: branchCheck.comment,
      })
      gh(["issue", "edit", number, "--add-label", "needs-human"])
      return emit({ trusted: "false" })
    }
    prBranch = pr.headRefName
  }

  emit({
    trusted: "true",
    mode: fix.mode,
    pr: fix.pr === undefined ? "" : String(fix.pr),
    source: fix.source,
    round: fix.round === undefined ? "" : String(fix.round),
    pr_branch: prBranch,
  })
}

if (isMain(import.meta.url)) main()
