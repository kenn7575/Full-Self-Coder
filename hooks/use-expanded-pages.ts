"use client"

import { usePersistedFlags } from "@/hooks/use-persisted-flags"

// Page ids are globally unique, so one key covers every workspace.
const STORAGE_KEY = "fsc:page-tree-expanded"

/**
 * The sidebar tree's remembered expand/collapse state, persisted in
 * localStorage. The server render sees no remembered state.
 */
export function useExpandedPages() {
  const { state, setFlags } = usePersistedFlags(STORAGE_KEY)
  return { state, setExpanded: setFlags }
}
