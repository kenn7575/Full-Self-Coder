// Kill switch + daily run cap for the agent workflows.
import { gh, isMain, repo, setOutput } from "./lib.mjs"

export const AGENT_WORKFLOWS = [
  "daily-feature.yml",
  "fix-issue.yml",
  "weekly-refactor.yml",
  "pr-review.yml",
]

/**
 * @param {{ enabled?: string; cap?: string; runsToday: number; countsTowardCap: boolean }} input
 * @returns {{ run: boolean; reason: string }}
 */
export function decideGuard({ enabled, cap, runsToday, countsTowardCap }) {
  if (enabled?.toLowerCase() === "false") {
    return { run: false, reason: "AGENTS_ENABLED is false (kill switch)" }
  }
  const limit = parseInt(cap ?? "", 10) || 15
  if (countsTowardCap && runsToday >= limit) {
    return {
      run: false,
      reason: `daily run cap reached (${runsToday}/${limit})`,
    }
  }
  return { run: true, reason: "ok" }
}

/** Count agent workflow runs created since 00:00 UTC, excluding this run. */
function countRunsToday() {
  const today = new Date().toISOString().slice(0, 10)
  const self = process.env.GITHUB_RUN_ID
  let total = 0
  for (const file of AGENT_WORKFLOWS) {
    const out = gh([
      "api",
      "-X",
      "GET",
      `repos/${repo()}/actions/workflows/${file}/runs`,
      "-f",
      `created=>=${today}`,
      "-F",
      "per_page=100",
    ])
    const runs = JSON.parse(out).workflow_runs ?? []
    total += runs.filter(
      (r) =>
        String(r.id) !== self &&
        r.conclusion !== "skipped" &&
        r.conclusion !== "cancelled"
    ).length
  }
  return total
}

if (isMain(import.meta.url)) {
  const countsTowardCap =
    process.env.GUARD_ENFORCE_CAP?.toLowerCase() !== "false"
  const runsToday = countsTowardCap ? countRunsToday() : 0
  const result = decideGuard({
    enabled: process.env.AGENTS_ENABLED,
    cap: process.env.AGENT_DAILY_RUN_CAP,
    runsToday,
    countsTowardCap,
  })
  setOutput("run", String(result.run))
  setOutput("reason", result.reason)
}
