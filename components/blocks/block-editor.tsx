"use client"

import { ChevronRightIcon } from "lucide-react"
import {
  type ReactNode,
  type Ref,
  useEffect,
  useId,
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
import { SlashMenu, slashOptionId } from "@/components/blocks/slash-menu"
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
import {
  arrowDirection,
  blockBeside,
  type Direction,
  mergeTexts,
  splitText,
} from "@/lib/block-navigation"
import {
  moveHighlight,
  removeSlash,
  SLASH_MENU_ITEMS,
  slashJustTyped,
  slashMenuStillOpen,
} from "@/lib/slash-menu"
import { cn } from "@/lib/utils"

export type BlockEditorHandle = {
  /** Focuses the first block, creating one if the page is empty. */
  startWriting: () => void
}

type Focus = { id: string; caret: "start" | "end" | number }

/** The open slash menu: which block, where its slash is, what's highlighted. */
type Slash = { blockId: string; index: number; highlight: number }

/** Where a new block goes: after a block (or at the end), or inside one. */
type Place = { after: string | null } | { inside: string }

const DIVIDER_ARROWS: Record<string, Direction> = {
  ArrowUp: "previous",
  ArrowLeft: "previous",
  ArrowDown: "next",
  ArrowRight: "next",
}

const SAVE_DELAY_MS = 500

// Block ids are globally unique, so one key covers every page.
const OPEN_TOGGLES_KEY = "fsc:open-toggles"

/** Modified arrows (selecting, word or line jumps) keep their usual meaning. */
function hasModifier(e: {
  shiftKey: boolean
  altKey: boolean
  ctrlKey: boolean
  metaKey: boolean
}) {
  return e.shiftKey || e.altKey || e.ctrlKey || e.metaKey
}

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
 * Arrow keys move between blocks: Up from a block's first line, Down from
 * its last, Left from its very start and Right from its very end. Enter in
 * the middle of text splits the block there, and Backspace at the start of
 * a text block joins it onto the end of the block above. "/" at the start of
 * a word opens the slash menu of block types (arrows move, Enter or Tab
 * picks, Escape closes): an empty block turns into the pick, otherwise the
 * pick is added below.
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
  const [slash, setSlash] = useState<Slash | null>(null)
  const slashMenuId = useId()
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
    const caret =
      focus.caret === "start"
        ? 0
        : focus.caret === "end"
          ? field.value.length
          : focus.caret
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

  /**
   * Creates a block at `place` holding `content`, shows it and puts the
   * caret at its start. After a block means after anything nested in it,
   * at the same level; inside means as its first nested block.
   */
  async function createBlock(place: Place, type: BlockType, content = "") {
    const inside = "inside" in place ? place.inside : null
    const after = "after" in place ? place.after : null
    const block = await createTextBlockAction(
      pageId,
      after,
      type,
      inside,
      content
    )
    saved.current.set(block.id, block.content)
    // A new toggle starts open, ready for something to go inside it.
    if (block.type === "toggle") setToggleOpen([block.id], true)
    setBlocks((current) => {
      const index = inside
        ? current.findIndex((b) => b.id === inside) + 1
        : after
          ? insertionIndexAfter(current, after)
          : current.length
      return [...current.slice(0, index), block, ...current.slice(index)]
    })
    setFocus({ id: block.id, caret: "start" })
  }

  /** A new block after `afterId` (and anything nested in it), same level. */
  function addBlockAfter(afterId: string | null, type: BlockType = "text") {
    run(() => createBlock({ after: afterId }, type))
  }

  /** A new text block as the first one nested inside `parentId`. */
  function addBlockInside(parentId: string) {
    setToggleOpen([parentId], true)
    run(() => createBlock({ inside: parentId }, "text"))
  }

  /**
   * Enter: the text after the caret moves into a new block below (or into
   * an open toggle), and the text before it stays. The new block is saved
   * before the old one is shortened, so a failure can't lose text.
   */
  function splitBlock(
    block: BlockSummary,
    field: HTMLTextAreaElement,
    place: Place,
    type: BlockType
  ) {
    const original = field.value
    const { before, after } = splitText(field)
    field.value = before
    cancelPendingSave(block.id)
    rememberText(block.id, before)
    run(async () => {
      try {
        await createBlock(place, type, after)
      } catch (error) {
        field.value = original
        rememberText(block.id, original)
        throw error
      }
      if (saved.current.get(block.id) === before) return
      saved.current.set(block.id, before)
      const result = await updateBlockTextAction(block.id, before)
      if (result.error) setError(result.error)
    })
  }

  /** Moves focus to the block before or after `id`, if there is one. */
  function focusBeside(id: string, direction: Direction) {
    const target = blockBeside(visibleBlocks(blocks, isOpen), id, direction)
    if (!target) return false
    setFocus({
      id: target.id,
      caret: direction === "previous" ? "end" : "start",
    })
    return true
  }

  /**
   * Backspace at the start of a text block: its text joins the end of the
   * block above, then it is deleted (in that order, so nothing is lost if
   * the delete fails). Above a divider, it moves onto the divider instead.
   * Returns false when there is nothing to join onto.
   */
  function joinWithPrevious(block: BlockSummary, text: string) {
    const above = blockBeside(
      visibleBlocks(blocks, isOpen),
      block.id,
      "previous"
    )
    if (!above) return false
    if (above.type === "divider") {
      setFocus({ id: above.id, caret: "end" })
      return true
    }
    const aboveField = fields.current.get(above.id)
    const aboveText =
      aboveField instanceof HTMLTextAreaElement
        ? aboveField.value
        : above.content
    const merged = mergeTexts(aboveText, text)
    if (!merged) return false
    if (aboveField instanceof HTMLTextAreaElement) {
      aboveField.value = merged.text
    }
    cancelPendingSave(above.id)
    cancelPendingSave(block.id)
    saved.current.set(above.id, merged.text)
    saved.current.delete(block.id)
    setBlocks((current) =>
      current
        .filter((b) => b.id !== block.id)
        .map((b) => (b.id === above.id ? { ...b, content: merged.text } : b))
    )
    setFocus({ id: above.id, caret: merged.caret })
    run(async () => {
      const result = await updateBlockTextAction(above.id, merged.text)
      if (result.error) {
        setError(result.error)
        return
      }
      await deleteBlockAction(block.id)
    })
    return true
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

  /**
   * Picks `type` from the slash menu: the slash goes, then an empty block
   * becomes that type and one with text gets a new block of it below.
   */
  function pickFromSlashMenu(
    block: BlockSummary,
    field: HTMLTextAreaElement,
    type: BlockType
  ) {
    if (!slash) return
    const { text, caret } = removeSlash(field.value, slash.index)
    setSlash(null)
    field.value = text
    field.setSelectionRange(caret, caret)
    if (text === "") {
      turnInto(block.id, type, "")
      // A divider holds no text, so writing goes on below it.
      if (type === "divider") addBlockAfter(block.id)
      return
    }
    save(block.id, text)
    addBlockAfter(block.id, type)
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
              const direction = DIVIDER_ARROWS[e.key]
              if (direction && !hasModifier(e)) {
                if (focusBeside(block.id, direction)) e.preventDefault()
              } else if (e.key === "Enter") {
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
    const menuOpen = slash?.blockId === block.id
    return (
      <div key={block.id}>
        <div className={cn("relative flex items-start", look.rowClassName)}>
          {leading}
          <textarea
            ref={(el) => {
              if (el) fields.current.set(block.id, el)
              else fields.current.delete(block.id)
            }}
            aria-label={look.label}
            aria-controls={menuOpen ? slashMenuId : undefined}
            aria-activedescendant={
              menuOpen ? slashOptionId(slashMenuId, slash.highlight) : undefined
            }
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
              const caret = field.selectionStart
              if (menuOpen) {
                if (!slashMenuStillOpen(field.value, slash.index, caret)) {
                  setSlash(null)
                }
              } else {
                const index = slashJustTyped(field.value, caret)
                if (index !== null) {
                  setSlash({ blockId: block.id, index, highlight: 0 })
                }
              }
              scheduleSave(block.id, field.value)
            }}
            onSelect={(e) => {
              // Moving the caret away from the slash closes the menu.
              const field = e.currentTarget
              if (
                menuOpen &&
                !slashMenuStillOpen(
                  field.value,
                  slash.index,
                  field.selectionStart
                )
              ) {
                setSlash(null)
              }
            }}
            onBlur={(e) => {
              if (menuOpen) setSlash(null)
              save(block.id, e.currentTarget.value)
            }}
            onKeyDown={(e) => {
              if (e.nativeEvent.isComposing) return
              const field = e.currentTarget
              if (menuOpen) {
                // The open slash menu takes the keys that drive it.
                const count = SLASH_MENU_ITEMS.length
                if (e.key === "ArrowDown" || e.key === "ArrowUp") {
                  e.preventDefault()
                  const delta = e.key === "ArrowDown" ? 1 : -1
                  setSlash({
                    ...slash,
                    highlight: moveHighlight(slash.highlight, delta, count),
                  })
                  return
                }
                if (
                  (e.key === "Enter" || e.key === "Tab") &&
                  !hasModifier(e)
                ) {
                  e.preventDefault()
                  const item = SLASH_MENU_ITEMS[slash.highlight]
                  pickFromSlashMenu(block, field, item.type)
                  return
                }
                if (e.key === "Escape") {
                  e.preventDefault()
                  setSlash(null)
                  return
                }
              }
              const direction = hasModifier(e)
                ? null
                : arrowDirection(e.key, field)
              if (direction) {
                const edge = direction === "previous" ? 0 : field.value.length
                if (field.selectionStart === edge) {
                  if (focusBeside(block.id, direction)) e.preventDefault()
                } else if (e.key === "ArrowUp" || e.key === "ArrowDown") {
                  // The caret is on the first (or last) line of text, but
                  // that line may wrap. Let the browser move the caret; if it
                  // lands on the edge, it was on the top (or bottom) visual
                  // row, so carry on into the next block.
                  setTimeout(() => {
                    if (
                      document.activeElement === field &&
                      field.selectionStart === edge &&
                      field.selectionEnd === edge
                    ) {
                      focusBeside(block.id, direction)
                    }
                  })
                }
              } else if (
                e.key === "Enter" &&
                (e.ctrlKey || e.metaKey) &&
                isToggle
              ) {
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
                splitBlock(block, field, { inside: block.id }, "text")
              } else if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault()
                splitBlock(
                  block,
                  field,
                  { after: block.id },
                  nextBlockType(block.type)
                )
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
              } else if (
                e.key === "Backspace" &&
                field.selectionStart === 0 &&
                field.selectionEnd === 0 &&
                children.length === 0 &&
                joinWithPrevious(block, field.value)
              ) {
                // Joined onto the block above (or moved onto a divider).
                e.preventDefault()
              }
            }}
          />
          {menuOpen && (
            <SlashMenu
              id={slashMenuId}
              highlight={slash.highlight}
              onHighlight={(highlight) => setSlash({ ...slash, highlight })}
              onPick={(type) => {
                const field = fields.current.get(block.id)
                if (field instanceof HTMLTextAreaElement) {
                  pickFromSlashMenu(block, field, type)
                }
              }}
            />
          )}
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
