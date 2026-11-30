/**
 * Test-only email/password sign-in. Enabled with E2E_AUTH_ENABLED=true and
 * never on Vercel, so it cannot reach production.
 */
export function isTestAuthEnabled(
  env: Partial<NodeJS.ProcessEnv> = process.env
) {
  return env.E2E_AUTH_ENABLED === "true" && !env.VERCEL
}
