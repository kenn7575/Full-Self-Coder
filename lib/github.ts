import "server-only"
import { createAppAuth } from "@octokit/auth-app"
import { Octokit } from "@octokit/rest"

export function getRepoCoords(): { owner: string; repo: string } {
  const value = process.env.GITHUB_REPO
  const [owner, repo] = value?.split("/") ?? []
  if (!owner || !repo) {
    throw new Error("GITHUB_REPO must be set to owner/repo")
  }
  return { owner, repo }
}

export function isGitHubAppConfigured(): boolean {
  return Boolean(
    process.env.GITHUB_APP_ID &&
      process.env.GITHUB_APP_PRIVATE_KEY &&
      process.env.GITHUB_APP_INSTALLATION_ID
  )
}

let client: Octokit | undefined

/** GitHub client: App-installation auth when configured, else unauthenticated (public repo reads). */
export function getGitHubClient(): Octokit {
  if (client) return client
  if (isGitHubAppConfigured()) {
    client = new Octokit({
      authStrategy: createAppAuth,
      auth: {
        appId: process.env.GITHUB_APP_ID,
        privateKey: process.env.GITHUB_APP_PRIVATE_KEY!.replace(/\\n/g, "\n"),
        installationId: Number(process.env.GITHUB_APP_INSTALLATION_ID),
      },
    })
  } else {
    client = new Octokit()
  }
  return client
}
