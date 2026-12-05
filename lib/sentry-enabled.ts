/**
 * Sentry reports only from the Vercel production deployment, and only when a
 * DSN is configured. Local dev and preview builds would otherwise send noise
 * to the Sentry -> GitHub issue pipeline. The DSN comes from the environment
 * (NEXT_PUBLIC_SENTRY_DSN), never from source, so clones and forks of this
 * public repo don't report into our Sentry project. Evaluated at build time in
 * next.config.ts and inlined as SENTRY_ENABLED so browser, server and edge agree.
 */
export function shouldEnableSentry(env: Record<string, string | undefined>) {
  return env.VERCEL_ENV === "production" && Boolean(env.NEXT_PUBLIC_SENTRY_DSN)
}
