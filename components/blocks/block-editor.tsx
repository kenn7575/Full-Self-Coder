"use client"

import {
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
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import {
  BLOCK_TEXT_MAX_LENGTH,
  type BlockSummary,
  type BlockType,
  headingLevel,
  isListType,
  listNumbers,
  markdownShortcut,
  nextBlockType,
} from "@/lib/block-content"
import { cn } from "@/lib/utils"

export type BlockEditorHandle = {
  /** Focuses the first block, creating one if the page is empty. */
  startWriting: () => void
}

type Focus = { id: string; caret: "start" | "end" }

const SAVE_DELAY_MS = 500

const fieldClass =
  "field-sizing-content -mx-1 min-h-7 resize-none rounded-md bg-transparent px-1 py-0.5 leading-relaxed outline-none placeholder:text-muted-foreground/60 placeholder:opacity-0 focus:placeholder:opacity-100 focus-visible:ring-2 focus-visible:ring-ring/30"

/** Accessible label, placeholder and type styles for a block kind. */
function blockLook(type: string, listNumber?: number) {
  if (type === "to_do") {
    return { label: "To-do", placeholder: "To-do", className: "" }
  }
  if (type === "bulleted_list") {
    return { label: "Bulleted list item", placeholder: "List", className: "" }
  }
  if (type === "numbered_list") {
    return {
      label: `Numbered list item ${listNumber ?? 1}`,
      placeholder: "List",
      className: "",
    }
  }
  switch (headingLevel(type)) {
    case 1:
      return {
        label: "Heading 1",
        placeholder: "Heading 1",
        className: "mt-6 text-3xl leading-tight font-bold",
      }
    case 2:
      return {
        label: "Heading 2",
        placeholder: "Heading 2",
        className: "mt-4 text-2xl leading-tight font-semibold",
      }
    case 3:
      return {
        label: "Heading 3",
        placeholder: "Heading 3",
        className: "mt-2 text-xl leading-snug font-semibold",
      }
    default:
      return {
        label: "Text block",
        placeholder: "Type something… (# heading, - list, [] to-do)",
        className: "",
      }
  }
}

/**
 * The page's blocks as plain text fields. Text saves shortly after typing
 * pauses and when focus leaves a block. Enter adds an empty text block below
 * (Shift+Enter is a line break) and Backspace in an empty block deletes it.
 * Typing "# ", "## " or "### " at the start of a text block turns it into a
 * heading, "- " or "* " into a bulleted list item, "1. " into a numbered
 * one and "[] " into a to-do; Backspace at the start of any of these turns it
 * back into text. Enter in a list item or to-do continues the list; Enter in
 * an empty one ends it. A to-do's checkbox ticks on click, Space when it has
 * focus, or Ctrl/Cmd+Enter while typing in it.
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
  const [blocks, setBlocks] = useState(initialBlocks)
  const [focus, setFocus] = useState<Focus | null>(null)
  const [error, setError] = useState<string>()
  const [isPending, startTransition] = useTransition()
  const fields = useRef(new Map<string, HTMLTextAreaElement>())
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
    const caret = focus.caret === "start" ? 0 : field.value.length
    field.setSelectionRange(caret, caret)
  }, [focus])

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

  function save(id: string, text: string) {
    cancelPendingSave(id)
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
    // The server clears the checkmark too, so a new to-do starts unticked.
    setBlocks((current) =>
      current.map((b) => (b.id === id ? { ...b, type, checked: false } : b))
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

  function addBlockAfter(afterId: string | null, type: BlockType = "text") {
    run(async () => {
      const block = await createTextBlockAction(pageId, afterId, type)
      saved.current.set(block.id, block.content)
      setBlocks((current) => {
        const index = afterId
          ? current.findIndex((b) => b.id === afterId) + 1
          : current.length
        return [...current.slice(0, index), block, ...current.slice(index)]
      })
      setFocus({ id: block.id, caret: "start" })
    })
  }

  function removeBlock(id: string) {
    const index = blocks.findIndex((b) => b.id === id)
    const neighbour = blocks[index - 1] ?? blocks[index + 1]
    setBlocks((current) => current.filter((b) => b.id !== id))
    cancelPendingSave(id)
    saved.current.delete(id)
    if (neighbour) {
      setFocus({
        id: neighbour.id,
        caret: neighbour === blocks[index - 1] ? "end" : "start",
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

  return (
    <section
      aria-label="Page content"
      aria-busy={isPending}
      className="flex flex-col gap-1"
    >
      {blocks.map((block) => {
        const number = numbers.get(block.id)
        const look = blockLook(block.type, number)
        const marker =
          block.type === "bulleted_list"
            ? "•"
            : block.type === "numbered_list"
              ? `${number}.`
              : null
        const isDone = block.type === "to_do" && block.checked
        // Every block keeps the same element structure (the marker slot is
        // just empty), so turning a block into a list item or to-do doesn't
        // remount its field and lose the text and caret.
        return (
          <div key={block.id} className="flex items-start">
            {block.type === "to_do" ? (
              <span className="flex h-7 min-w-6 shrink-0 items-center justify-end pr-1.5">
                <Checkbox
                  aria-label="Done"
                  checked={block.checked}
                  onCheckedChange={(checked) => setChecked(block.id, checked)}
                />
              </span>
            ) : (
              marker && (
                <span
                  aria-hidden="true"
                  className="min-w-6 shrink-0 py-0.5 pr-1 text-right leading-relaxed text-muted-foreground tabular-nums select-none"
                >
                  {marker}
                </span>
              )
            )}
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
                  return
                }
                scheduleSave(block.id, field.value)
              }}
              onBlur={(e) => save(block.id, e.currentTarget.value)}
              onKeyDown={(e) => {
                if (e.nativeEvent.isComposing) return
                const field = e.currentTarget
                if (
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
                  // Like Notion: the first Backspace drops the heading or
                  // list style.
                  e.preventDefault()
                  turnInto(block.id, "text", field.value)
                } else if (e.key === "Backspace" && field.value === "") {
                  e.preventDefault()
                  removeBlock(block.id)
                }
              }}
            />
          </div>
        )
      })}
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
