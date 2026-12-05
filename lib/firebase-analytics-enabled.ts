/**
 * Firebase Analytics runs only on the Vercel production deployment, and only
 * when the web config (API key, app id, measurement id) is set. Local dev,
 * previews, e2e runs and forks of this public repo would otherwise send noise
 * into our Google Analytics property. Evaluated at build time in
 * next.config.ts and inlined as FIREBASE_ANALYTICS_ENABLED.
 */
export function shouldEnableAnalytics(env: Record<string, string | undefined>) {
  return (
    env.VERCEL_ENV === "production" &&
    env.NEXT_PUBLIC_FIREBASE_EMULATORS !== "true" &&
    Boolean(env.NEXT_PUBLIC_FIREBASE_API_KEY) &&
    Boolean(env.NEXT_PUBLIC_FIREBASE_APP_ID) &&
    Boolean(env.NEXT_PUBLIC_FIREBASE_MEASUREMENT_ID)
  )
}
