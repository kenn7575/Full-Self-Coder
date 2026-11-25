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
import { formatAutoMeta, parseAutoMeta } from "../../lib/auto-meta.mjs"
import { gh, isMain, repo, setOutput } from "./lib.mjs"

/**
 * @param {string} body
 * @param {{ trigger: string; source?: string; issue?: number; title: string }} ctx
 * @returns {string}
 */
export function normalizePrBody(body, ctx) {
  let out = body ?? ""
  if (!/^##\s+Release notes\b/im.test(out)) {
    out = `## Release notes\n- ${ctx.title}\n\n${out}`
  }
  if (!parseAutoMeta(out)) {
    const meta = { trigger: ctx.trigger }
    if (ctx.source) meta.source = ctx.source
    if (ctx.issue !== undefined) meta.issue = ctx.issue
    out = `${out.trimEnd()}\n\n${formatAutoMeta(meta)}`
  }
  if (ctx.issue !== undefined && !out.includes(`Fixes #${ctx.issue}`)) {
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

/** @param {string[]} args @param {string} [cwd] */
function git(args, cwd) {
  return execFileSync("git", args, {
    encoding: "utf8",
    cwd,
    stdio: ["ignore", "pipe", "inherit"],
  }).trim()
}

/** Publish screenshots to the orphan `screenshots` branch; returns raw base URL. */
function publishScreenshots(branch, files) {
  const dir = mkdtempSync(path.join(tmpdir(), "screenshots-"))
  try {
    git(["worktree", "add", "--detach", dir, "HEAD"])
    const exists = git(["ls-remote", "--heads", "origin", "screenshots"]) !== ""
    if (exists) {
      git(["fetch", "origin", "screenshots"])
      git(["checkout", "-B", "screenshots", "FETCH_HEAD"], dir)
    } else {
      git(["switch", "--orphan", "screenshots"], dir)
    }
    const target = path.join(dir, branch)
    mkdirSync(target, { recursive: true })
    for (const f of files) copyFileSync(f, path.join(target, path.basename(f)))
    git(["add", "--", branch], dir)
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
  } finally {
    try {
      git(["worktree", "remove", "--force", dir])
    } catch {
      rmSync(dir, { recursive: true, force: true })
    }
  }
  return `https://raw.githubusercontent.com/${repo()}/screenshots/${branch}`
}

function main() {
  const branch = process.env.BRANCH
  const ahead = parseInt(git(["rev-list", "--count", "origin/main..HEAD"]), 10)
  if (!ahead) {
    setOutput("opened", "false")
    return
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
    body = rewriteScreenshotLinks(body, publishScreenshots(branch, shots))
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
    setOutput("opened", "true")
    setOutput("pr", number ?? "")
  } finally {
    rmSync(tmp, { recursive: true, force: true })
  }
}

if (isMain(import.meta.url)) main()
