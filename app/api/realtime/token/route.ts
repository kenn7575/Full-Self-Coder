import { getSession } from "@/lib/session"
import { getFirebaseAdmin } from "@/lib/firebase-admin"

export const runtime = "nodejs"

export async function GET() {
  const session = await getSession()
  if (!session) {
    return Response.json({ error: "unauthorized" }, { status: 401 })
  }
  const token = await getFirebaseAdmin().auth.createCustomToken(session.user.id)
  return Response.json({ token }, { headers: { "Cache-Control": "no-store" } })
}
