"use client"

import { ChevronRightIcon } from "lucide-react"
import {
  type ReactNode,
  type Ref,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
  useTransition,
} from "react"

import {
  createTextBlockAction,
  deleteBlockAction,
  setBlockCheckedAction,
  turnBlockIntoAction,
  updateBlockTextAction,
} from "@/app/(app)/block-actions"
import { blockLook } from "@/components/blocks/block-look"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { usePersistedFlags } from "@/hooks/use-persisted-flags"
import {
  BLOCK_TEXT_MAX_LENGTH,
  type BlockSummary,
  type BlockType,
  insertionIndexAfter,
  isListType,
  listNumbers,
  markdownShortcut,
  nextBlockType,
  visibleBlocks,
} from "@/lib/block-content"
import { cn } from "@/lib/utils"

export type BlockEditorHandle = {
  /** Focuses the first block, creating one if the page is empty. */
  startWriting: () => void
}

type Focus = { id: string; caret: "start" | "end" }

const SAVE_DELAY_MS = 500

// Block ids are globally unique, so one key covers every page.
const OPEN_TOGGLES_KEY = "fsc:open-toggles"

const fieldClass =
  "field-sizing-content -mx-1 min-h-7 resize-none rounded-md bg-transparent px-1 py-0.5 leading-relaxed outline-none placeholder:text-muted-foreground/60 placeholder:opacity-0 focus:placeholder:opacity-100 focus-visible:ring-2 focus-visible:ring-ring/30"

/**
 * The page's blocks as plain text fields. Text saves shortly after typing
 * pauses and when focus leaves a block. Enter adds an empty text block below
 * (Shift+Enter is a line break) and Backspace in an empty block deletes it.
 * Typing "# ", "## " or "### " at the start of a text block turns it into a
 * heading, "- " or "* " into a bulleted list item, "1. " into a numbered
 * one, "[] " into a to-do, "> " into a toggle, '" ' into a quote and "! "
 * into a callout; Backspace at the start of any of these turns it back into
 * text. Enter after a quote or callout starts a text block; Shift+Enter adds
 * a line inside it. Enter in a list item or to-do
 * continues the list; Enter in an empty one ends it. A to-do's checkbox
 * ticks on click, Space when it has focus, or Ctrl/Cmd+Enter while typing in
 * it. A toggle shows or hides the blocks nested inside it on click of its
 * arrow or Ctrl/Cmd+Enter; Enter in an open toggle starts its first nested
 * block. Which toggles are open is remembered in this browser. "---" alone
 * in a text block turns it into a divider and starts a text block below;
 * a focused divider takes Enter (new block below) and Backspace (delete).
 */
export function BlockEditor({
  pageId,
  initialBlocks,
  ref,
}: {
  pageId: string
  initialBlocks: BlockSummary[]
  ref?: Ref<BlockEditorHandle>
}) {
  // In reading order: every block is followed by the blocks nested in it.
  const [blocks, setBlocks] = useState(initialBlocks)
  const [focus, setFocus] = useState<Focus | null>(null)
  const [error, setError] = useState<string>()
  const [isPending, startTransition] = useTransition()
  const { state: openToggles, setFlags: setToggleOpen } =
    usePersistedFlags(OPEN_TOGGLES_KEY)
  // Each block's text field, or the divider itself (which holds no text).
  const fields = useRef(new Map<string, HTMLElement>())
  // Last text sent to the server per block, to skip no-op saves.
  const saved = useRef(new Map(initialBlocks.map((b) => [b.id, b.content])))
  // Typed text waiting for its debounced save, with the timer that sends it.
  const pending = useRef(
    new Map<string, { text: string; timer: ReturnType<typeof setTimeout> }>()
  )

  // Leaving the page (or opening another one) sends any unsaved text.
  useEffect(() => {
    const queue = pending.current
    return () => {
      for (const [id, { text, timer }] of queue) {
        clearTimeout(timer)
        void updateBlockTextAction(id, text).catch(() => {})
      }
      queue.clear()
    }
  }, [])

  useEffect(() => {
    if (!focus) return
    const field = fields.current.get(focus.id)
    if (!field) return
    field.focus()
    if (!(field instanceof HTMLTextAreaElement)) return
    const caret = focus.caret === "start" ? 0 : field.value.length
    field.setSelectionRange(caret, caret)
  }, [focus])

  const isOpen = (id: string) => openToggles[id] ?? false

  function run(action: () => Promise<void>) {
    startTransition(async () => {
      try {
        setError(undefined)
        await action()
      } catch {
        setError("Couldn't save your changes. Try again.")
      }
    })
  }

  function cancelPendingSave(id: string) {
    const entry = pending.current.get(id)
    if (entry) clearTimeout(entry.timer)
    pending.current.delete(id)
  }

  /** Saves shortly after typing pauses, so text survives a reload. */
  function scheduleSave(id: string, text: string) {
    cancelPendingSave(id)
    const timer = setTimeout(() => save(id, text), SAVE_DELAY_MS)
    pending.current.set(id, { text, timer })
  }

  /**
   * Keeps a block's latest text in state. Fields are uncontrolled, but a
   * closed toggle unmounts what's inside it, and reopening remounts those
   * fields from this text.
   */
  function rememberText(id: string, text: string) {
    setBlocks((current) =>
      current.some((b) => b.id === id && b.content !== text)
        ? current.map((b) => (b.id === id ? { ...b, content: text } : b))
        : current
    )
  }

  function save(id: string, text: string) {
    cancelPendingSave(id)
    rememberText(id, text)
    if (saved.current.get(id) === text) return
    saved.current.set(id, text)
    run(async () => {
      const result = await updateBlockTextAction(id, text)
      if (result.error) setError(result.error)
    })
  }

  /** Changes a block's type, saving its current text in the same write. */
  function turnInto(id: string, type: BlockType, text: string) {
    cancelPendingSave(id)
    saved.current.set(id, text)
    // A new toggle starts open, ready for something to go inside it.
    if (type === "toggle") setToggleOpen([id], true)
    // The server clears the checkmark too, so a new to-do starts unticked.
    setBlocks((current) =>
      current.map((b) =>
        b.id === id ? { ...b, type, content: text, checked: false } : b
      )
    )
    run(async () => {
      const result = await turnBlockIntoAction(id, type, text)
      if (result.error) setError(result.error)
    })
  }

  /** Ticks or unticks a to-do, showing it at once and saving it behind. */
  function setChecked(id: string, checked: boolean) {
    setBlocks((current) =>
      current.map((b) => (b.id === id ? { ...b, checked } : b))
    )
    run(() => setBlockCheckedAction(id, checked))
  }

  /** A new block after `afterId` (and anything nested in it), same level. */
  function addBlockAfter(afterId: string | null, type: BlockType = "text") {
    run(async () => {
      const block = await createTextBlockAction(pageId, afterId, type)
      saved.current.set(block.id, block.content)
      setBlocks((current) => {
        const index = afterId
          ? insertionIndexAfter(current, afterId)
          : current.length
        return [...current.slice(0, index), block, ...current.slice(index)]
      })
      setFocus({ id: block.id, caret: "start" })
    })
  }

  /** A new text block as the first one nested inside `parentId`. */
  function addBlockInside(parentId: string) {
    setToggleOpen([parentId], true)
    run(async () => {
      const block = await createTextBlockAction(pageId, null, "text", parentId)
      saved.current.set(block.id, block.content)
      setBlocks((current) => {
        const index = current.findIndex((b) => b.id === parentId) + 1
        return [...current.slice(0, index), block, ...current.slice(index)]
      })
      setFocus({ id: block.id, caret: "start" })
    })
  }

  function removeBlock(id: string) {
    const visible = visibleBlocks(blocks, isOpen)
    const index = visible.findIndex((b) => b.id === id)
    const previous = visible[index - 1]
    const neighbour = previous ?? visible[index + 1]
    setBlocks((current) => current.filter((b) => b.id !== id))
    cancelPendingSave(id)
    saved.current.delete(id)
    if (neighbour) {
      setFocus({
        id: neighbour.id,
        caret: neighbour === previous ? "end" : "start",
      })
    }
    run(() => deleteBlockAction(id))
  }

  useImperativeHandle(ref, () => ({
    startWriting() {
      const first = blocks[0]
      if (first) setFocus({ id: first.id, caret: "end" })
      else addBlockAfter(null)
    },
  }))

  const numbers = listNumbers(blocks)
  // Blocks grouped by parent; one whose parent is missing shows at the top.
  const ids = new Set(blocks.map((b) => b.id))
  const childrenOf = new Map<string | null, BlockSummary[]>()
  for (const block of blocks) {
    const parent =
      block.parentId && ids.has(block.parentId) ? block.parentId : null
    const siblings = childrenOf.get(parent) ?? []
    siblings.push(block)
    childrenOf.set(parent, siblings)
  }

  function renderBlock(block: BlockSummary): ReactNode {
    const look = blockLook(block.type, numbers.get(block.id))
    const isDone = block.type === "to_do" && block.checked
    const isToggle = block.type === "toggle"
    const open = isToggle && isOpen(block.id)
    const children = childrenOf.get(block.id) ?? []
    const childrenId = `block-children-${block.id}`

    let leading: ReactNode = null
    if (block.type === "to_do") {
      leading = (
        <span className="flex h-7 min-w-6 shrink-0 items-center justify-end pr-1.5">
          <Checkbox
            aria-label="Done"
            checked={block.checked}
            onCheckedChange={(checked) => setChecked(block.id, checked)}
          />
        </span>
      )
    } else if (isToggle) {
      leading = (
        <span className="flex h-7 min-w-6 shrink-0 items-center justify-end pr-1">
          <button
            type="button"
            aria-label="Toggle contents"
            aria-expanded={open}
            aria-controls={open ? childrenId : undefined}
            onClick={() => setToggleOpen([block.id], !open)}
            className="flex size-5 items-center justify-center rounded-sm text-muted-foreground outline-none hover:bg-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/50"
          >
            <ChevronRightIcon
              aria-hidden
              className={cn(
                "size-4 transition-transform motion-reduce:transition-none",
                open && "rotate-90"
              )}
            />
          </button>
        </span>
      )
    } else if (look.marker) {
      leading = (
        <span
          aria-hidden="true"
          className="min-w-6 shrink-0 py-0.5 pr-1 text-right leading-relaxed text-muted-foreground tabular-nums select-none"
        >
          {look.marker}
        </span>
      )
    }

    // A closed toggle hides what's inside; nested blocks under any other
    // kind (e.g. a toggle turned back into text) stay indented below it.
    const showChildren = isToggle ? open : children.length > 0
    const nested = showChildren && (
      <div
        id={childrenId}
        role={isToggle ? "group" : undefined}
        aria-label={isToggle ? "Inside toggle" : undefined}
        className="flex flex-col gap-1 pl-6"
      >
        {children.map(renderBlock)}
        {isToggle && children.length === 0 && (
          <button
            type="button"
            disabled={isPending}
            onClick={() => addBlockInside(block.id)}
            className="-mx-1 self-start rounded-md px-1 py-0.5 text-left leading-relaxed text-muted-foreground/70 outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring/30"
          >
            Empty toggle. Add a block inside
          </button>
        )}
      </div>
    )

    if (block.type === "divider") {
      // No text to type, so the divider itself takes focus: Enter adds a
      // text block below it, Backspace or Delete removes it.
      return (
        <div key={block.id}>
          <div
            ref={(el) => {
              if (el) fields.current.set(block.id, el)
              else fields.current.delete(block.id)
            }}
            role="group"
            aria-label={look.label}
            tabIndex={0}
            className="-mx-1 flex h-7 cursor-default items-center rounded-md px-1 outline-none focus:bg-accent/60 focus-visible:ring-2 focus-visible:ring-ring/30"
            onMouseDown={(e) => {
              // Focus without the browser's default handling on a div.
              e.preventDefault()
              e.currentTarget.focus()
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault()
                addBlockAfter(block.id)
              } else if (
                (e.key === "Backspace" || e.key === "Delete") &&
                children.length === 0
              ) {
                e.preventDefault()
                removeBlock(block.id)
              }
            }}
          >
            <hr className="w-full border-border" />
          </div>
          {nested}
        </div>
      )
    }

    // Every block keeps the same element structure (the leading slot is
    // just empty), so turning a block into a list item, to-do or toggle
    // doesn't remount its field and lose the text and caret.
    return (
      <div key={block.id}>
        <div className={cn("flex items-start", look.rowClassName)}>
          {leading}
          <textarea
            ref={(el) => {
              if (el) fields.current.set(block.id, el)
              else fields.current.delete(block.id)
            }}
            aria-label={look.label}
            defaultValue={block.content}
            maxLength={BLOCK_TEXT_MAX_LENGTH}
            rows={1}
            placeholder={look.placeholder}
            className={cn(
              fieldClass,
              "min-w-0 flex-1",
              look.className,
              isDone && "text-muted-foreground line-through"
            )}
            onChange={(e) => {
              const field = e.currentTarget
              const shortcut =
                block.type === "text" ? markdownShortcut(field.value) : null
              // Only when the marker was just typed (the caret sits right
              // after it), so later edits to "# ..." text don't convert it.
              if (
                shortcut &&
                field.selectionStart ===
                  field.value.length - shortcut.text.length
              ) {
                field.value = shortcut.text
                field.setSelectionRange(0, 0)
                turnInto(block.id, shortcut.type, shortcut.text)
                // A divider holds no text, so writing goes on below it.
                if (shortcut.type === "divider") addBlockAfter(block.id)
                return
              }
              scheduleSave(block.id, field.value)
            }}
            onBlur={(e) => save(block.id, e.currentTarget.value)}
            onKeyDown={(e) => {
              if (e.nativeEvent.isComposing) return
              const field = e.currentTarget
              if (e.key === "Enter" && (e.ctrlKey || e.metaKey) && isToggle) {
                // Ctrl/Cmd+Enter opens or closes the toggle being typed in.
                e.preventDefault()
                setToggleOpen([block.id], !open)
              } else if (
                e.key === "Enter" &&
                (e.ctrlKey || e.metaKey) &&
                block.type === "to_do"
              ) {
                // Ctrl/Cmd+Enter ticks or unticks the to-do being typed in.
                e.preventDefault()
                setChecked(block.id, !block.checked)
              } else if (
                e.key === "Enter" &&
                !e.shiftKey &&
                isListType(block.type) &&
                field.value === ""
              ) {
                // Enter on an empty list item ends the list.
                e.preventDefault()
                turnInto(block.id, "text", "")
              } else if (e.key === "Enter" && !e.shiftKey && open) {
                // Enter in an open toggle writes inside it.
                e.preventDefault()
                save(block.id, field.value)
                addBlockInside(block.id)
              } else if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault()
                save(block.id, field.value)
                addBlockAfter(block.id, nextBlockType(block.type))
              } else if (
                e.key === "Backspace" &&
                block.type !== "text" &&
                field.selectionStart === 0 &&
                field.selectionEnd === 0
              ) {
                // Like Notion: the first Backspace drops the heading, list
                // or toggle style.
                e.preventDefault()
                turnInto(block.id, "text", field.value)
              } else if (
                e.key === "Backspace" &&
                field.value === "" &&
                children.length === 0
              ) {
                // A block with nested blocks isn't deleted this way, so a
                // stray Backspace can't take its contents with it.
                e.preventDefault()
                removeBlock(block.id)
              }
            }}
          />
        </div>
        {nested}
      </div>
    )
  }

  return (
    <section
      aria-label="Page content"
      aria-busy={isPending}
      className="flex flex-col gap-1"
    >
      {(childrenOf.get(null) ?? []).map(renderBlock)}
      {blocks.length === 0 && (
        <Button
          variant="ghost"
          className="self-start text-muted-foreground"
          disabled={isPending}
          onClick={() => addBlockAfter(null)}
        >
          Start writing
        </Button>
      )}
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
    </section>
  )
}
