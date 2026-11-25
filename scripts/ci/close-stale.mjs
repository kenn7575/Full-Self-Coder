// Close auto PRs that have sat in needs-human for too long.
import { agentsDisabled, gh, isMain } from "./lib.mjs"

const DAY_MS = 24 * 60 * 60 * 1000

/**
 * @param {{ number: number; labels: string[]; updatedAt: string; headRefName: string }[]} prs
 * @param {Date} now
 * @param {number} [days]
 * @returns {number[]}
 */
export function selectStalePrs(prs, now, days = 7) {
  return prs
    .filter(
      (pr) =>
        pr.labels.includes("needs-human") &&
        pr.headRefName.startsWith("auto/") &&
        now.getTime() - new Date(pr.updatedAt).getTime() >= days * DAY_MS
    )
    .map((pr) => pr.number)
}

export const STALE_COMMENT =
  "Closed after 7 days in needs-human; the roadmap item is reopened for a simpler retry."

function main() {
  if (agentsDisabled(process.env.AGENTS_ENABLED)) {
    console.log("AGENTS_ENABLED is false (kill switch): skipping close-stale")
    return
  }
  const prs = JSON.parse(
    gh([
      "pr",
      "list",
      "--state",
      "open",
      "--label",
      "needs-human",
      "--json",
      "number,labels,updatedAt,headRefName",
      "--limit",
      "200",
    ])
  ).map((pr) => ({ ...pr, labels: pr.labels.map((l) => l.name) }))

  for (const number of selectStalePrs(prs, new Date())) {
    // Deleting the branch keeps a later run from colliding with it.
    gh([
      "pr",
      "close",
      String(number),
      "--delete-branch",
      "--comment",
      STALE_COMMENT,
    ])
  }
}

if (isMain(import.meta.url)) main()
