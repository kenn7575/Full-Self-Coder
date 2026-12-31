"use client"

import { FileTextIcon, SearchIcon } from "lucide-react"
import { useRouter } from "next/navigation"
import { useEffect, useId, useMemo, useRef, useState } from "react"

import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import type { PageTreeInput } from "@/lib/page-tree"
import {
  isQuickFindShortcut,
  moveQuickFindSelection,
  QUICK_FIND_KEYSHORTCUTS,
  searchPages,
} from "@/lib/quick-find"
import { cn } from "@/lib/utils"

/**
 * Sidebar "Search" button plus the quick find dialog it opens. Ctrl/Cmd+K
 * opens it from anywhere in the app (unless a focused control already used
 * the keystroke, like linking selected text). Type to filter the active
 * workspace's pages by title, arrows to pick, Enter to open.
 */
export function QuickFind({ pages }: { pages: PageTreeInput[] }) {
  const [open, setOpen] = useState(false)

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.defaultPrevented || event.repeat) return
      if (!isQuickFindShortcut(event)) return
      event.preventDefault()
      setOpen((wasOpen) => !wasOpen)
    }
    window.addEventListener("keydown", onKeyDown)
    return () => window.removeEventListener("keydown", onKeyDown)
  }, [])

  return (
    <>
      <Button
        variant="ghost"
        className="w-full justify-start"
        aria-haspopup="dialog"
        aria-keyshortcuts={QUICK_FIND_KEYSHORTCUTS}
        title="Search pages (Ctrl+K)"
        onClick={() => setOpen(true)}
      >
        <SearchIcon data-icon="inline-start" />
        Search
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent
          showCloseButton={false}
          className="top-24 translate-y-0 gap-0 p-0 sm:max-w-lg"
        >
          {/* Remounted on every open, so the query starts empty. */}
          {open && (
            <QuickFindPanel pages={pages} onDone={() => setOpen(false)} />
          )}
        </DialogContent>
      </Dialog>
    </>
  )
}

function QuickFindPanel({
  pages,
  onDone,
}: {
  pages: PageTreeInput[]
  onDone: () => void
}) {
  const router = useRouter()
  const listId = useId()
  const list = useRef<HTMLDivElement>(null)
  const [query, setQuery] = useState("")
  const [highlight, setHighlight] = useState(0)
  const results = useMemo(() => searchPages(pages, query), [pages, query])
  const active =
    results.length > 0 ? Math.min(highlight, results.length - 1) : -1
  const optionId = (index: number) => `${listId}-option-${index}`

  useEffect(() => {
    if (active < 0) return
    list.current
      ?.querySelector(`#${CSS.escape(optionId(active))}`)
      ?.scrollIntoView({ block: "nearest" })
    // optionId only depends on listId.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, listId])

  function openPage(id: string) {
    onDone()
    router.push(`/app/p/${id}`)
  }

  return (
    <>
      <DialogTitle className="sr-only">Search pages</DialogTitle>
      <DialogDescription className="sr-only">
        Type to filter pages by title. Use the arrow keys to choose a page and
        Enter to open it.
      </DialogDescription>
      <div className="flex items-center gap-2 border-b px-3 py-2">
        <SearchIcon
          aria-hidden
          className="size-4 shrink-0 text-muted-foreground"
        />
        <Input
          role="combobox"
          aria-label="Search pages"
          aria-expanded="true"
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={active >= 0 ? optionId(active) : undefined}
          placeholder="Search pages…"
          autoComplete="off"
          spellCheck={false}
          value={query}
          onChange={(e) => {
            setQuery(e.target.value)
            setHighlight(0)
          }}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown" || e.key === "ArrowUp") {
              e.preventDefault()
              setHighlight(
                moveQuickFindSelection(
                  Math.max(active, 0),
                  results.length,
                  e.key === "ArrowDown" ? 1 : -1
                )
              )
            } else if (e.key === "Enter" && !e.nativeEvent.isComposing) {
              e.preventDefault()
              if (active >= 0) openPage(results[active].id)
            }
          }}
          className="h-8 border-0 bg-transparent px-0 focus-visible:ring-0 dark:bg-transparent"
        />
      </div>
      <div
        ref={list}
        id={listId}
        role="listbox"
        aria-label="Pages"
        className="flex max-h-80 flex-col overflow-y-auto p-1"
      >
        {results.map((result, index) => (
          <div
            key={result.id}
            id={optionId(index)}
            role="option"
            aria-selected={index === active}
            // Keep focus in the search field.
            onMouseDown={(e) => e.preventDefault()}
            onMouseMove={() => {
              if (index !== active) setHighlight(index)
            }}
            onClick={() => openPage(result.id)}
            className={cn(
              "flex cursor-default items-center gap-2 rounded-md px-2 py-1.5 text-sm select-none",
              index === active && "bg-accent text-accent-foreground"
            )}
          >
            <FileTextIcon
              aria-hidden
              className="size-4 shrink-0 text-muted-foreground"
            />
            <span className="truncate">{result.title}</span>
            {result.path.length > 0 && (
              <span className="ml-auto max-w-[50%] shrink-0 truncate text-xs text-muted-foreground">
                {result.path.join(" / ")}
              </span>
            )}
          </div>
        ))}
      </div>
      {results.length === 0 && (
        <p role="status" className="px-3 pb-3 text-sm text-muted-foreground">
          {query.trim() ? "No pages match your search." : "No pages yet."}
        </p>
      )}
    </>
  )
}
