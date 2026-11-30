// Weekly janitor: escalate idle auto PRs and retry stalled auto-fix issues,
// so a lost event or a guard-blocked run never stalls work silently.
import { parseAutoMeta } from "../../lib/auto-meta.mjs"
import { agentsDisabled, gh, isMain, sameLogin } from "./lib.mjs"

const DAY_MS = 24 * 60 * 60 * 1000

/** Hidden marker on every retry comment; counted to cap retries. */
export const RETRY_MARKER = "<!-- auto-retry -->"
/** Retries per issue before it goes to needs-human. */
export const MAX_RETRIES = 2
/** Issues retried per run. */
export const RETRY_CAP = 5

/**
 * @param {string} updatedAt ISO timestamp
 * @param {Date} now
 * @param {number} days
 * @returns {boolean}
 */
function idleFor(updatedAt, now, days) {
  return now.getTime() - new Date(updatedAt).getTime() >= days * DAY_MS
}

/**
 * (a) Open `auto/*` PRs with no `needs-human` label and no activity for
 * `days` days. close-stale reaps them 7 days after they are labelled.
 * @param {{ number: number; labels: string[]; updatedAt: string; headRefName: string }[]} prs
 * @param {Date} now
 * @param {number} [days]
 * @returns {number[]}
 */
export function selectIdlePrs(prs, now, days = 7) {
  return prs
    .filter(
      (pr) =>
        pr.headRefName.startsWith("auto/") &&
        !pr.labels.includes("needs-human") &&
        idleFor(pr.updatedAt, now, days)
    )
    .map((pr) => pr.number)
}

/**
 * Issues that already have an open `auto/*` PR (its auto-meta names the
 * issue). Retrying those would open a duplicate PR.
 * @param {{ headRefName: string; body?: string | null }[]} prs
 * @returns {Set<number>}
 */
export function issuesWithOpenPrs(prs) {
  const busy = new Set()
  for (const pr of prs) {
    if (!pr.headRefName.startsWith("auto/")) continue
    const issue = parseAutoMeta(pr.body)?.issue
    if (typeof issue === "number") busy.add(issue)
  }
  return busy
}

/**
 * (b) Open `auto-fix` issues without `needs-human`, idle for `days` days and
 * without an open PR, oldest first, at most `cap`.
 * @param {{ number: number; labels: string[]; updatedAt: string }[]} issues
 * @param {Date} now
 * @param {{ days?: number; cap?: number; busy?: Set<number> }} [opts]
 * @returns {number[]}
 */
export function selectRetryIssues(issues, now, opts = {}) {
  const { days = 2, cap = RETRY_CAP, busy = new Set() } = opts
  return issues
    .filter(
      (i) =>
        i.labels.includes("auto-fix") &&
        !i.labels.includes("needs-human") &&
        !busy.has(i.number) &&
        idleFor(i.updatedAt, now, days)
    )
    .sort((a, b) => Date.parse(a.updatedAt) - Date.parse(b.updatedAt))
    .slice(0, cap)
    .map((i) => i.number)
}

/**
 * Count earlier janitor retries. Comments are public, so only the bot's own
 * count; without a bot login every marker counts (fails towards needs-human).
 * @param {{ author?: { login?: string } | null; body?: string | null }[]} comments
 * @param {string | undefined} botLogin
 * @returns {number}
 */
export function countRetryMarkers(comments, botLogin) {
  return comments.filter(
    (c) =>
      (c.body ?? "").includes(RETRY_MARKER) &&
      (!botLogin || sameLogin(c.author?.login ?? "", botLogin))
  ).length
}

/**
 * @param {number} priorRetries
 * @param {number} [max]
 * @returns {"retry" | "needs-human"}
 */
export function decideRetry(priorRetries, max = MAX_RETRIES) {
  return priorRetries >= max ? "needs-human" : "retry"
}

/**
 * @param {number} attempt 1-based
 * @param {number} [max]
 * @returns {string}
 */
export function buildRetryComment(attempt, max = MAX_RETRIES) {
  return `${RETRY_MARKER}\nNo activity for 2 days, so the weekly janitor re-applied \`auto-fix\` to retry the fix (automatic retry ${attempt} of ${max}).`
}

/**
 * @param {number} [max]
 * @returns {string}
 */
export function buildGiveUpComment(max = MAX_RETRIES) {
  return `Needs a human: ${max} automatic retries did not resolve this issue, so the janitor stopped retrying.`
}

export const IDLE_PR_COMMENT =
  "Needs a human: this automated PR had no activity for 7 days. It will be closed after 7 more days in needs-human."

/**
 * Run `fn`, logging instead of throwing, so one bad item does not stop the
 * rest. Returns false on failure.
 * @param {string} what
 * @param {() => void} fn
 */
function attempt(what, fn) {
  try {
    fn()
    return true
  } catch (err) {
    console.log(
      `::error::${what} failed: ${String(err instanceof Error ? err.message : err).replace(/\r?\n/g, " ")}`
    )
    return false
  }
}

function main() {
  if (agentsDisabled(process.env.AGENTS_ENABLED)) {
    console.log("AGENTS_ENABLED is false (kill switch): skipping the janitor")
    return
  }
  const now = new Date()
  let ok = true

  const prs = JSON.parse(
    gh([
      "pr",
      "list",
      "--state",
      "open",
      "--json",
      "number,labels,updatedAt,headRefName,body",
      "--limit",
      "200",
    ])
  ).map((pr) => ({ ...pr, labels: pr.labels.map((l) => l.name) }))

  for (const number of selectIdlePrs(prs, now)) {
    const done = attempt(`escalating idle PR #${number}`, () => {
      gh(["pr", "edit", String(number), "--add-label", "needs-human"])
      gh(["pr", "comment", String(number), "--body-file", "-"], {
        input: IDLE_PR_COMMENT,
      })
    })
    if (!done) ok = false
  }

  const issues = JSON.parse(
    gh([
      "issue",
      "list",
      "--state",
      "open",
      "--label",
      "auto-fix",
      "--json",
      "number,labels,updatedAt",
      "--limit",
      "200",
    ])
  ).map((i) => ({ ...i, labels: i.labels.map((l) => l.name) }))

  const busy = issuesWithOpenPrs(prs)
  for (const number of selectRetryIssues(issues, now, { busy })) {
    const done = attempt(`retrying issue #${number}`, () => {
      const n = String(number)
      const { comments } = JSON.parse(
        gh(["issue", "view", n, "--json", "comments"])
      )
      const prior = countRetryMarkers(comments ?? [], process.env.BOT_LOGIN)
      if (decideRetry(prior) === "needs-human") {
        gh(["issue", "edit", n, "--add-label", "needs-human"])
        gh(["issue", "comment", n, "--body-file", "-"], {
          input: buildGiveUpComment(),
        })
        return
      }
      gh(["issue", "comment", n, "--body-file", "-"], {
        input: buildRetryComment(prior + 1),
      })
      // Re-adding the label fires `labeled`, which starts the fix workflow.
      gh(["issue", "edit", n, "--remove-label", "auto-fix"])
      gh(["issue", "edit", n, "--add-label", "auto-fix"])
    })
    if (!done) ok = false
  }

  if (!ok) process.exitCode = 1
}

if (isMain(import.meta.url)) main()
