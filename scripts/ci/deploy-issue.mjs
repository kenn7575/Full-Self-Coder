// Open an auto-fix issue when a production deploy fails.
import { readFileSync } from "node:fs"
import { formatAutoMeta } from "../../lib/auto-meta.mjs"
import { gh, isMain, repo } from "./lib.mjs"

/**
 * @param {{ sha: string; url?: string; environment: string; event: string }} i
 * @returns {{ title: string; body: string; labels: string[] }}
 */
export function buildDeployIssue(i) {
  const body = [
    `The production deploy failed for commit ${i.sha} (event: ${i.event}, environment: ${i.environment}).`,
    i.url ? `Deployment: ${i.url}` : "",
    `deploy-failure:${i.sha}`,
    formatAutoMeta({ source: "deploy", sha: i.sha }),
  ]
    .filter(Boolean)
    .join("\n\n")
  return {
    title: `[Deploy] production deploy failed for ${i.sha.slice(0, 7)}`,
    body,
    labels: ["auto-fix", "source:deploy"],
  }
}

/**
 * True when `body` has the dedupe marker as its own line.
 * @param {string | null | undefined} body
 * @param {string} sha
 * @returns {boolean}
 */
export function hasMarker(body, sha) {
  if (!body) return false
  return body
    .split(/\r?\n/)
    .some((line) => line.trim() === `deploy-failure:${sha}`)
}

/** @param {string} sha */
function alreadyReported(sha) {
  try {
    const found = JSON.parse(
      gh([
        "search",
        "issues",
        `deploy-failure:${sha}`,
        "--repo",
        repo(),
        "--json",
        "number",
        "--limit",
        "1",
      ])
    )
    if (found.length > 0) return true
  } catch (err) {
    console.log(
      `::warning::issue search failed, falling back to list: ${err instanceof Error ? err.message : err}`
    )
  }
  // The search index lags behind issue creation; check recent issues directly.
  const recent = JSON.parse(
    gh([
      "issue",
      "list",
      "--repo",
      repo(),
      "--label",
      "source:deploy",
      "--state",
      "all",
      "--limit",
      "100",
      "--json",
      "body",
    ])
  )
  return recent.some((issue) => hasMarker(issue.body, sha))
}

function main() {
  const event = JSON.parse(readFileSync(process.env.GITHUB_EVENT_PATH, "utf8"))
  const payload = event.client_payload ?? {}
  const environment = String(payload.environment ?? "")
  if (environment.toLowerCase() !== "production") return
  const sha = payload.git?.sha
  if (!sha) {
    console.log("::warning::deploy event has no git.sha; skipping")
    return
  }
  if (alreadyReported(sha)) return

  const issue = buildDeployIssue({
    sha,
    url: payload.url,
    environment: "production",
    event: String(event.action ?? ""),
  })
  gh(
    [
      "issue",
      "create",
      "--title",
      issue.title,
      "--body-file",
      "-",
      ...issue.labels.flatMap((l) => ["--label", l]),
    ],
    { input: issue.body }
  )
}

if (isMain(import.meta.url)) main()
