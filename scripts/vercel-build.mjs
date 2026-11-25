import { execSync } from "node:child_process"
import { pathToFileURL } from "node:url"

/**
 * Commands Vercel's build should run for the given environment.
 * Migrations only run on production so preview deployments never touch
 * the production database.
 *
 * @param {Record<string, string | undefined>} env
 * @returns {string[]}
 */
export function buildCommands(env) {
  if (env.VERCEL_ENV === "production") {
    return ["npx prisma migrate deploy", "npx next build"]
  }
  return ["npx next build"]
}

/**
 * Runs the commands sequentially, exiting non-zero on the first failure.
 *
 * @param {string[]} commands
 * @returns {void}
 */
function run(commands) {
  for (const cmd of commands) {
    try {
      execSync(cmd, { stdio: "inherit" })
    } catch (err) {
      process.exit(typeof err.status === "number" ? err.status : 1)
    }
  }
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  run(buildCommands(process.env))
}
