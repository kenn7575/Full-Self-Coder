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
  updateBlockTextAction,
} from "@/app/(app)/block-actions"
import { Button } from "@/components/ui/button"
import { BLOCK_TEXT_MAX_LENGTH, type BlockSummary } from "@/lib/block-content"

export type BlockEditorHandle = {
  /** Focuses the first block, creating one if the page is empty. */
  startWriting: () => void
}

type Focus = { id: string; caret: "start" | "end" }

const SAVE_DELAY_MS = 500

/**
 * The page's blocks as plain text fields. Text saves shortly after typing
 * pauses and when focus leaves a block. Enter adds an empty block below (Shift+Enter is a line break) and
 * Backspace in an empty block deletes it.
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

  function addBlockAfter(afterId: string | null) {
    run(async () => {
      const block = await createTextBlockAction(pageId, afterId)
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

  return (
    <section
      aria-label="Page content"
      aria-busy={isPending}
      className="flex flex-col gap-1"
    >
      {blocks.map((block) => (
        <textarea
          key={block.id}
          ref={(el) => {
            if (el) fields.current.set(block.id, el)
            else fields.current.delete(block.id)
          }}
          aria-label="Text block"
          defaultValue={block.content}
          maxLength={BLOCK_TEXT_MAX_LENGTH}
          rows={1}
          placeholder="Type something…"
          className="field-sizing-content -mx-1 min-h-7 resize-none rounded-md bg-transparent px-1 py-0.5 leading-relaxed outline-none placeholder:text-muted-foreground/60 placeholder:opacity-0 focus:placeholder:opacity-100 focus-visible:ring-2 focus-visible:ring-ring/30"
          onChange={(e) => scheduleSave(block.id, e.currentTarget.value)}
          onBlur={(e) => save(block.id, e.currentTarget.value)}
          onKeyDown={(e) => {
            if (e.nativeEvent.isComposing) return
            const field = e.currentTarget
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault()
              save(block.id, field.value)
              addBlockAfter(block.id)
            } else if (e.key === "Backspace" && field.value === "") {
              e.preventDefault()
              removeBlock(block.id)
            }
          }}
        />
      ))}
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
