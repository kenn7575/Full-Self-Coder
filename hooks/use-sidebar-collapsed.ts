"use client"

import { useCallback } from "react"

import { usePersistedFlags } from "@/hooks/use-persisted-flags"

const STORAGE_KEY = "fsc:sidebar"

/**
 * Whether the app sidebar is collapsed, persisted in localStorage and shared
 * by every component that calls this hook. The server render sees it open.
 */
export function useSidebarCollapsed() {
  const { state, setFlags } = usePersistedFlags(STORAGE_KEY)
  const collapsed = state.collapsed === true
  const setCollapsed = useCallback(
    (value: boolean) => setFlags(["collapsed"], value),
    [setFlags]
  )
  return { collapsed, setCollapsed }
}
