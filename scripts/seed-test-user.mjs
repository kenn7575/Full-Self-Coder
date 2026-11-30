import { pathToFileURL } from "node:url"

import { TEST_USER } from "../lib/test-user.mjs"

export { TEST_USER }

/**
 * Creates the e2e test user through the running app's sign-up endpoint.
 * Requires the server to run with E2E_AUTH_ENABLED=true. An already
 * existing user counts as success.
 */
export async function seedTestUser(baseUrl) {
  const res = await fetch(`${baseUrl}/api/auth/sign-up/email`, {
    method: "POST",
    // better-auth rejects requests without a matching origin.
    headers: { "Content-Type": "application/json", Origin: baseUrl },
    body: JSON.stringify(TEST_USER),
  })
  if (res.ok) return

  const body = await res.text()
  let code
  try {
    code = JSON.parse(body).code
  } catch {}
  if (typeof code === "string" && code.includes("USER_ALREADY_EXISTS")) return

  throw new Error(`Seeding test user failed (${res.status}): ${body}`)
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const baseUrl = process.env.BASE_URL ?? "http://localhost:3000"
  seedTestUser(baseUrl).then(
    () => console.log(`Test user ${TEST_USER.email} is ready at ${baseUrl}`),
    (error) => {
      console.error(error)
      process.exit(1)
    }
  )
}
