// Pure sidebar helpers shared by client components (no server-only import).

type ShortcutKey = {
  key: string
  ctrlKey: boolean
  metaKey: boolean
  shiftKey: boolean
  altKey: boolean
}

/** Ctrl+\ (Cmd+\ on macOS) shows or hides the sidebar. */
export function isToggleSidebarShortcut(e: ShortcutKey): boolean {
  return e.key === "\\" && (e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey
}

/** Shown in the toggle's tooltip and announced via aria-keyshortcuts. */
export const TOGGLE_SIDEBAR_KEYSHORTCUTS = "Control+\\ Meta+\\"
