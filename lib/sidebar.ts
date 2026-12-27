// Pure sidebar helpers shared by client components (no server-only import).

import type { Keystroke } from "@/lib/keystroke"

/** Ctrl+\ (Cmd+\ on macOS) shows or hides the sidebar. */
export function isToggleSidebarShortcut(e: Keystroke): boolean {
  return e.key === "\\" && (e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey
}

/** Shown in the toggle's tooltip and announced via aria-keyshortcuts. */
export const TOGGLE_SIDEBAR_KEYSHORTCUTS = "Control+\\ Meta+\\"
