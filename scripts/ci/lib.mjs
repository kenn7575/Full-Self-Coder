// Shared helpers for the CI pipeline scripts (`node scripts/ci/<x>.mjs`).
import { execFileSync } from "node:child_process"
import { randomBytes } from "node:crypto"
import { appendFileSync } from "node:fs"
import { pathToFileURL } from "node:url"

/**
 * Run `gh` and return trimmed stdout. Inherits env so GH_TOKEN flows through.
 * @param {string[]} args
 * @param {{ input?: string }} [opts] optional stdin
 * @returns {string}
 */
export function gh(args, opts = {}) {
  return execFileSync("gh", args, {
    encoding: "utf8",
    input: opts.input,
    env: process.env,
    stdio: ["pipe", "pipe", "inherit"],
  }).trim()
}

/**
 * Write a step output to $GITHUB_OUTPUT (or the console when unset).
 * Multi-line values use GitHub's heredoc syntax with a random delimiter.
 * @param {string} name
 * @param {string} value
 */
export function setOutput(name, value) {
  const text = String(value ?? "")
  const file = process.env.GITHUB_OUTPUT
  if (!file) {
    console.log(`${name}=${text}`)
    return
  }
  if (/[\r\n]/.test(text)) {
    const delim = `EOF_${randomBytes(8).toString("hex")}`
    appendFileSync(file, `${name}<<${delim}\n${text}\n${delim}\n`)
  } else {
    appendFileSync(file, `${name}=${text}\n`)
  }
}

/** @returns {string} `owner/name` of the current repository */
export function repo() {
  return process.env.GITHUB_REPOSITORY
}

/**
 * True when the module is the process entrypoint (not imported by a test).
 * @param {string} importMetaUrl
 * @returns {boolean}
 */
export function isMain(importMetaUrl) {
  return (
    !!process.argv[1] && importMetaUrl === pathToFileURL(process.argv[1]).href
  )
}

/**
 * Normalize a GitHub login: lowercase, strip leading `app/` (gh CLI spelling)
 * and trailing `[bot]` (REST event spelling).
 * @param {string} login
 * @returns {string}
 */
function normalizeLogin(login) {
  return String(login ?? "")
    .toLowerCase()
    .replace(/^app\//, "")
    .replace(/\[bot\]$/, "")
}

/**
 * The App token can push anywhere, so only `auto/*` branches may be published
 * or worked on by agents.
 * @param {string | undefined} branch
 * @returns {boolean}
 */
export function isPublishableBranch(branch) {
  return (
    typeof branch === "string" &&
    branch.startsWith("auto/") &&
    branch !== "auto/"
  )
}

/**
 * Kill switch, same semantics as the guard: only an explicit "false" (any
 * case) disables agents; unset means enabled.
 * @param {string | undefined} value AGENTS_ENABLED
 * @returns {boolean}
 */
export function agentsDisabled(value) {
  return value?.toLowerCase() === "false"
}

/**
 * Compare two GitHub logins regardless of bot spelling.
 * @param {string} a
 * @param {string} b
 * @returns {boolean}
 */
export function sameLogin(a, b) {
  const x = normalizeLogin(a)
  return x !== "" && x === normalizeLogin(b)
}
