import { after } from "next/server"
import * as Sentry from "@sentry/nextjs"
import {
  getGitHubClient,
  getRepoCoords,
  isGitHubAppConfigured,
} from "@/lib/github"
import {
  createIssueFromSentry,
  githubIssueGateway,
} from "@/lib/sentry-to-github"
import { parseSentryWebhook, verifySentrySignature } from "@/lib/sentry-webhook"

export const runtime = "nodejs"

export async function POST(request: Request) {
  // Verify against the raw body before any JSON parsing.
  const rawBody = await request.text()
  const secret = process.env.SENTRY_WEBHOOK_SECRET ?? ""
  if (
    !verifySentrySignature(
      rawBody,
      request.headers.get("sentry-hook-signature"),
      secret
    )
  ) {
    return Response.json({ error: "invalid signature" }, { status: 401 })
  }

  let json: unknown
  try {
    json = JSON.parse(rawBody)
  } catch {
    return Response.json({ error: "invalid json" }, { status: 400 })
  }

  const event = parseSentryWebhook(
    request.headers.get("sentry-hook-resource"),
    json
  )
  if (!event) return Response.json({ ignored: true }, { status: 200 })

  if (!isGitHubAppConfigured()) {
    return Response.json({ error: "github not configured" }, { status: 503 })
  }

  // Sentry expects a reply within ~1s, so the GitHub calls run after the response.
  after(async () => {
    try {
      const gateway = githubIssueGateway(getGitHubClient(), getRepoCoords())
      const result = await createIssueFromSentry(event, gateway)
      console.log("sentry webhook result", result)
    } catch (error) {
      console.error("sentry webhook failed", error)
      Sentry.captureException(error)
    }
  })

  return Response.json({ accepted: true }, { status: 202 })
}
