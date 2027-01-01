import { isId } from "@/lib/action-input"
import { searchBlockContent } from "@/lib/block-search"
import { QUICK_FIND_QUERY_MAX_LENGTH } from "@/lib/quick-find"
import { getSession } from "@/lib/session"

export const runtime = "nodejs"

/**
 * Quick find's block-text search: `?workspaceId=…&q=…` returns
 * `{ matches: [{ pageId, snippet }] }` for the signed-in user's live pages in
 * that workspace. A GET route rather than a Server Action so each keystroke's
 * request can be aborted and doesn't queue behind mutations.
 */
export async function GET(request: Request) {
  const session = await getSession()
  if (!session) {
    return Response.json({ error: "unauthorized" }, { status: 401 })
  }
  const params = new URL(request.url).searchParams
  const workspaceId = params.get("workspaceId")
  if (!isId(workspaceId)) {
    return Response.json({ error: "workspaceId required" }, { status: 400 })
  }
  const query = (params.get("q") ?? "").slice(0, QUICK_FIND_QUERY_MAX_LENGTH)
  const matches = await searchBlockContent(session.user.id, workspaceId, query)
  return Response.json(
    { matches },
    { headers: { "Cache-Control": "no-store" } }
  )
}
