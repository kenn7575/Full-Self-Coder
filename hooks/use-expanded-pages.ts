"use client"

import { useCallback, useMemo, useSyncExternalStore } from "react"

import { parseExpandedState, type ExpandedState } from "@/lib/page-tree"

// Page ids are globally unique, so one key covers every workspace.
const STORAGE_KEY = "fsc:page-tree-expanded"

const listeners = new Set<() => void>()

function subscribe(listener: () => void) {
  listeners.add(listener)
  // Keep other tabs in sync.
  const onStorage = (event: StorageEvent) => {
    if (event.key === STORAGE_KEY) listener()
  }
  window.addEventListener("storage", onStorage)
  return () => {
    listeners.delete(listener)
    window.removeEventListener("storage", onStorage)
  }
}

// Fallback when localStorage is unavailable (blocked, quota): the state then
// lasts until the tab reloads.
let memoryRaw: string | null = null

function readRaw(): string | null {
  try {
    return window.localStorage.getItem(STORAGE_KEY)
  } catch {
    return memoryRaw
  }
}

function writeState(state: ExpandedState) {
  memoryRaw = JSON.stringify(state)
  try {
    window.localStorage.setItem(STORAGE_KEY, memoryRaw)
  } catch {
    // Keep the in-memory copy.
  }
  listeners.forEach((listener) => listener())
}

/**
 * The sidebar tree's remembered expand/collapse state, persisted in
 * localStorage. The server render sees no remembered state.
 */
export function useExpandedPages() {
  const raw = useSyncExternalStore(subscribe, readRaw, () => null)
  const state = useMemo(() => parseExpandedState(raw), [raw])

  const setExpanded = useCallback((ids: string[], expanded: boolean) => {
    const current = parseExpandedState(readRaw())
    if (ids.every((id) => current[id] === expanded)) return
    for (const id of ids) current[id] = expanded
    writeState(current)
  }, [])

  return { state, setExpanded }
}
