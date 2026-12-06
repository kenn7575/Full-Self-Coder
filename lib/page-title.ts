// Pure page-title helpers, safe to import from client components.

export const PAGE_TITLE_MAX_LENGTH = 200

/** Title shown in the UI; an empty title reads "Untitled". */
export function displayPageTitle(title: string) {
  return title.trim() || "Untitled"
}

/** Validates a user-entered page title. Empty is allowed (untitled). */
export function parsePageTitle(
  raw: unknown
): { title: string } | { error: string } {
  if (typeof raw !== "string") return { error: "Invalid page title." }
  const title = raw.trim()
  if (title.length > PAGE_TITLE_MAX_LENGTH) {
    return { error: `Use ${PAGE_TITLE_MAX_LENGTH} characters or fewer.` }
  }
  return { title }
}
