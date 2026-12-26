"use client"

import { PanelLeftIcon } from "lucide-react"
import { useCallback, useEffect, useRef } from "react"

import { Button } from "@/components/ui/button"
import { useSidebarCollapsed } from "@/hooks/use-sidebar-collapsed"
import {
  isToggleSidebarShortcut,
  TOGGLE_SIDEBAR_KEYSHORTCUTS,
} from "@/lib/sidebar"

const SIDEBAR_ID = "app-sidebar"

/** The app sidebar, hidden while collapsed. */
export function AppSidebar({ children }: { children: React.ReactNode }) {
  const { collapsed } = useSidebarCollapsed()
  return (
    <aside
      id={SIDEBAR_ID}
      aria-label="Sidebar"
      hidden={collapsed}
      className="flex shrink-0 flex-col gap-2 border-b bg-sidebar p-2 text-sidebar-foreground md:sticky md:top-0 md:h-svh md:w-60 md:border-r md:border-b-0"
    >
      {children}
    </aside>
  )
}

/**
 * Shows or hides the sidebar, by click or with Ctrl/Cmd+\ from anywhere in
 * the app (including while editing text).
 */
export function SidebarToggle() {
  const { collapsed, setCollapsed } = useSidebarCollapsed()
  const buttonRef = useRef<HTMLButtonElement>(null)

  const toggle = useCallback(() => {
    const next = !collapsed
    // Hiding the sidebar would drop focus to <body>; keep keyboard users on
    // the toggle instead.
    if (
      next &&
      document.getElementById(SIDEBAR_ID)?.contains(document.activeElement)
    ) {
      buttonRef.current?.focus()
    }
    setCollapsed(next)
  }, [collapsed, setCollapsed])

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.defaultPrevented || event.repeat) return
      if (!isToggleSidebarShortcut(event)) return
      event.preventDefault()
      toggle()
    }
    window.addEventListener("keydown", onKeyDown)
    return () => window.removeEventListener("keydown", onKeyDown)
  }, [toggle])

  return (
    <Button
      ref={buttonRef}
      variant="ghost"
      size="icon"
      aria-label="Toggle sidebar"
      aria-controls={SIDEBAR_ID}
      aria-expanded={!collapsed}
      aria-keyshortcuts={TOGGLE_SIDEBAR_KEYSHORTCUTS}
      title={`${collapsed ? "Show" : "Hide"} sidebar (Ctrl+\\)`}
      onClick={toggle}
    >
      <PanelLeftIcon aria-hidden />
    </Button>
  )
}
