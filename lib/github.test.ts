import { afterEach, describe, expect, it, vi } from "vitest"
import { getRepoCoords, isGitHubAppConfigured } from "./github"

afterEach(() => {
  vi.unstubAllEnvs()
})

describe("github", () => {
  it("getRepoCoords splits GITHUB_REPO", () => {
    vi.stubEnv("GITHUB_REPO", "kenn7575/Full-Self-Coder")
    expect(getRepoCoords()).toEqual({
      owner: "kenn7575",
      repo: "Full-Self-Coder",
    })
  })

  it("getRepoCoords throws when GITHUB_REPO is unset", () => {
    vi.stubEnv("GITHUB_REPO", "")
    expect(() => getRepoCoords()).toThrow()
  })

  it("isGitHubAppConfigured false when any var missing", () => {
    vi.stubEnv("GITHUB_APP_ID", "1")
    vi.stubEnv("GITHUB_APP_PRIVATE_KEY", "key")
    vi.stubEnv("GITHUB_APP_INSTALLATION_ID", "")
    expect(isGitHubAppConfigured()).toBe(false)
  })

  it("isGitHubAppConfigured true when all vars set", () => {
    vi.stubEnv("GITHUB_APP_ID", "1")
    vi.stubEnv("GITHUB_APP_PRIVATE_KEY", "key")
    vi.stubEnv("GITHUB_APP_INSTALLATION_ID", "2")
    expect(isGitHubAppConfigured()).toBe(true)
  })
})
