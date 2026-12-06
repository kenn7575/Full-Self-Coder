import { createAuthClient } from "better-auth/react"

import { DEFAULT_AUTHENTICATED_PATH } from "@/lib/redirect"

// Same-origin: baseURL is inferred from window.location.
export const authClient = createAuthClient()

export const NETWORK_ERROR_MESSAGE =
  "Network error. Check your connection and try again."

/**
 * Starts the GitHub OAuth flow. On success the browser navigates away to
 * GitHub; on failure it resolves with `{ error }`. OAuth errors coming
 * back from GitHub land on /sign-in?error=<code>.
 *
 * better-auth returns `{ error }` for HTTP errors but rejects when the
 * request itself fails (offline, dropped connection: Safari reports
 * `TypeError: Load failed`), so that case is folded into `{ error }` too.
 */
export async function signInWithGitHub(
  callbackURL: string = DEFAULT_AUTHENTICATED_PATH
) {
  try {
    return await authClient.signIn.social({
      provider: "github",
      callbackURL,
      errorCallbackURL: "/sign-in",
    })
  } catch {
    return {
      data: null,
      error: { message: NETWORK_ERROR_MESSAGE, status: 0, statusText: "" },
    }
  }
}
