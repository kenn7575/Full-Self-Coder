"use client"

import { useCallback, useMemo, useSyncExternalStore } from "react"

import { parseExpandedState, type ExpandedState } from "@/lib/page-tree"

const listeners = new Map<string, Set<() => void>>()

// Fallback when localStorage is unavailable (blocked, quota): the state then
// lasts until the tab reloads.
const memoryRaw = new Map<string, string>()

function readRaw(key: string): string | null {
  try {
    return window.localStorage.getItem(key)
  } catch {
    return memoryRaw.get(key) ?? null
  }
}

function writeState(key: string, state: ExpandedState) {
  const raw = JSON.stringify(state)
  memoryRaw.set(key, raw)
  try {
    window.localStorage.setItem(key, raw)
  } catch {
    // Keep the in-memory copy.
  }
  listeners.get(key)?.forEach((listener) => listener())
}

/**
 * A remembered id → boolean map (e.g. which tree nodes or toggles are open),
 * persisted in localStorage under `key` and kept in sync across tabs. The
 * server render sees no remembered state.
 */
export function usePersistedFlags(key: string) {
  const subscribe = useCallback(
    (listener: () => void) => {
      const forKey = listeners.get(key) ?? new Set()
      forKey.add(listener)
      listeners.set(key, forKey)
      const onStorage = (event: StorageEvent) => {
        if (event.key === key) listener()
      }
      window.addEventListener("storage", onStorage)
      return () => {
        forKey.delete(listener)
        window.removeEventListener("storage", onStorage)
      }
    },
    [key]
  )
  const raw = useSyncExternalStore(
    subscribe,
    () => readRaw(key),
    () => null
  )
  const state = useMemo(() => parseExpandedState(raw), [raw])

  const setFlags = useCallback(
    (ids: string[], value: boolean) => {
      const current = parseExpandedState(readRaw(key))
      if (ids.every((id) => current[id] === value)) return
      for (const id of ids) current[id] = value
      writeState(key, current)
    },
    [key]
  )

  return { state, setFlags }
}
