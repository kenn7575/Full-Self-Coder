"use client"

import {
  type DragEvent,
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
  moveBlockAction,
  setBlockCheckedAction,
  turnBlockIntoAction,
  updateBlockTextAction,
} from "@/app/(app)/block-actions"
import {
  BLOCK_DRAG_TYPE,
  BlockDragHandle,
} from "@/components/blocks/block-drag-handle"
import { BlockLeading } from "@/components/blocks/block-leading"
import { blockLook } from "@/components/blocks/block-look"
import { MarkedText } from "@/components/blocks/marked-text"
import {
  SELECTION_TOOLBAR_ATTR,
  SelectionToolbar,
} from "@/components/blocks/selection-toolbar"
import { SlashMenu, slashOptionId } from "@/components/blocks/slash-menu"
import { Button } from "@/components/ui/button"
import { usePersistedFlags } from "@/hooks/use-persisted-flags"
import {
  BLOCK_TEXT_MAX_LENGTH,
  type BlockSummary,
  type BlockType,
  childrenByParent,
  insertionIndexAfter,
  isListType,
  listNumbers,
  markdownShortcut,
  nextBlockType,
  visibleBlocks,
} from "@/lib/block-content"
import {
  type DropPlacement,
  moveBlockInList,
  moveStepKey,
  siblingMoveTarget,
  wouldMoveInsideItself,
} from "@/lib/block-move"
import {
  arrowDirection,
  blockBeside,
  type Direction,
  dividerArrowDirection,
  hasModifier,
  mergeTexts,
  splitText,
} from "@/lib/block-navigation"
import {
  filterSlashMenuItems,
  moveHighlight,
  removeSlash,
  slashJustTyped,
  slashQuery,
} from "@/lib/slash-menu"
import {
  canLinkSelection,
  linkAt,
  linkSelection,
  linkShortcut,
  openLinkShortcut,
  pasteLink,
} from "@/lib/text-links"
import type { TextEdit } from "@/lib/text-edit"
import {
  activeMarks,
  hasMarks,
  type Mark,
  markShortcut,
  toggleMark,
} from "@/lib/text-marks"
import { cn } from "@/lib/utils"

export type BlockEditorHandle = {
  /** Focuses the first block, creating one if the page is empty. */
  startWriting: () => void
}

type Focus = { id: string; caret: "start" | "end" | number }

/**
 * The open slash menu: which block, where its slash is, what was typed
 * after it to filter the list, and which match is highlighted.
 */
type Slash = {
  blockId: string
  index: number
  query: string
  highlight: number
}

/**
 * Text selected in a block's field, which shows the formatting toolbar.
 * `linkRequest` counts Ctrl/Cmd+K presses that opened its link field.
 */
type Selection = {
  blockId: string
  text: string
  start: number
  end: number
  linkRequest?: number
}

/** Where a new block goes: after a block (or at the end), or inside one. */
type Place = { after: string | null } | { inside: string }

/** The block being dragged, and where it would land if dropped now. */
type Drag = {
  id: string
  over: { id: string; placement: DropPlacement } | null
}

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
 * Arrow keys move between blocks: Up from a block's first line, Down from
 * its last, Left from its very start and Right from its very end. Enter in
 * the middle of text splits the block there, and Backspace at the start of
 * a text block joins it onto the end of the block above. "/" at the start of
 * a word opens the slash menu of block types; typing after the slash filters
 * it (arrows move, Enter or Tab picks, Escape closes): the slash and what
 * was typed go, then an empty block turns into the pick, otherwise the pick
 * is added below. Dragging the grip left of a block moves it (with what's
 * nested in it) above or below the block it's dropped on, at that block's
 * nesting level. Ctrl/Cmd+Shift+Up or Down moves the focused block (with
 * what's nested in it) past its sibling above or below, keeping focus.
 * Ctrl/Cmd+B, I and E toggle **bold**, _italic_ and `code` on the selected
 * text (or start an empty pair at the caret). The markers are kept in the
 * text; a block that isn't being edited shows the formatting instead.
 * Selecting text floats a toolbar above the block with the same three marks
 * and a link button that asks for a URL (Ctrl/Cmd+K from the keyboard).
 * "```" at the start of a text block turns it into a code block: Enter and
 * Shift+Enter add lines inside it, Ctrl/Cmd+Enter starts a text block below,
 * and its text is kept as typed (no slash menu, marks, links or spellcheck).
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
  const [drag, setDrag] = useState<Drag | null>(null)
  // The block whose field has focus: it shows its raw marked-up text.
  const [editingId, setEditingId] = useState<string | null>(null)
  const [selection, setSelection] = useState<Selection | null>(null)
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

  /** Registers a block's field (or divider) in `fields` while it's mounted. */
  function fieldRef(id: string) {
    return (el: HTMLElement | null) => {
      if (el) fields.current.set(id, el)
      else fields.current.delete(id)
    }
  }

  /** Block `id`'s text field, or null for a divider or an unmounted block. */
  function textField(id: string): HTMLTextAreaElement | null {
    const field = fields.current.get(id)
    return field instanceof HTMLTextAreaElement ? field : null
  }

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

  /**
   * Changes a block's type, saving its current text in the same write. A
   * divider holds no text, so writing goes on in a new block below it.
   */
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
    if (type === "divider") addBlockAfter(id)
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
    // Where focus was when the block was asked for; see `setFocus` below.
    const focusedBefore = document.activeElement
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
    // Only take focus if it hasn't moved on (say, into a menu) while saving.
    const focusedNow = document.activeElement
    if (
      focusedNow === focusedBefore ||
      focusedNow === null ||
      focusedNow === document.body
    ) {
      setFocus({ id: block.id, caret: "start" })
    }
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
    const aboveField = textField(above.id)
    const merged = mergeTexts(aboveField?.value ?? above.content, text)
    if (!merged) return false
    if (aboveField) aboveField.value = merged.text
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
   * Puts `edit` (a formatting change to the selection) into block `id`'s
   * field and saves it behind. False when there is no edit or the text
   * would grow past the limit, so nothing changed.
   */
  function applyFieldEdit(
    id: string,
    field: HTMLTextAreaElement,
    edit: TextEdit | null
  ): boolean {
    if (!edit || edit.text.length > BLOCK_TEXT_MAX_LENGTH) return false
    setSlash(null)
    field.value = edit.text
    field.setSelectionRange(edit.start, edit.end)
    scheduleSave(id, edit.text)
    trackSelection(id, field)
    return true
  }

  /** Ctrl/Cmd+B, I or E: turns `mark` on or off for the selected text. */
  function applyMark(id: string, field: HTMLTextAreaElement, mark: Mark) {
    applyFieldEdit(
      id,
      field,
      toggleMark(field.value, field.selectionStart, field.selectionEnd, mark)
    )
  }

  /**
   * Shows the formatting toolbar over block `id` while text is selected in
   * its field, and hides it when the selection collapses.
   */
  function trackSelection(id: string, field: HTMLTextAreaElement) {
    const { value: text, selectionStart: start, selectionEnd: end } = field
    setSelection((current) => {
      if (start === end) return current?.blockId === id ? null : current
      return current?.blockId === id &&
        current.text === text &&
        current.start === start &&
        current.end === end
        ? current
        : { blockId: id, text, start, end }
    })
  }

  /** Ctrl/Cmd+K: opens the toolbar's link field for the selection. */
  function requestLink(id: string, field: HTMLTextAreaElement): boolean {
    const { value: text, selectionStart: start, selectionEnd: end } = field
    if (start === end || !canLinkSelection(text, start, end)) return false
    setSelection((current) => ({
      blockId: id,
      text,
      start,
      end,
      linkRequest: (current?.linkRequest ?? 0) + 1,
    }))
    return true
  }

  /** The toolbar's link button: links the selection to `url` if it can. */
  function applyToolbarLink(id: string, url: string): boolean {
    const field = textField(id)
    if (!field) return false
    const edit = linkSelection(
      field.value,
      field.selectionStart,
      field.selectionEnd,
      url
    )
    if (!edit || edit.text.length > BLOCK_TEXT_MAX_LENGTH) return false
    field.value = edit.text
    field.focus()
    field.setSelectionRange(edit.start, edit.end)
    scheduleSave(id, edit.text)
    setSelection(null)
    return true
  }

  /** Puts focus back in block `id`'s field, keeping what it had selected. */
  function refocusField(id: string) {
    const field = textField(id)
    if (!field) return
    field.focus()
    trackSelection(id, field)
  }

  /** Focus has left block `id` (and its toolbar): show it formatted. */
  function stopEditing(id: string) {
    setEditingId((current) => (current === id ? null : current))
    setSelection((current) => (current?.blockId === id ? null : current))
  }

  /** Pasting a URL over selected text links the text; true if it did. */
  function applyPastedLink(
    id: string,
    field: HTMLTextAreaElement,
    pasted: string
  ): boolean {
    return applyFieldEdit(
      id,
      field,
      pasteLink(field.value, field.selectionStart, field.selectionEnd, pasted)
    )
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
    const { text, caret } = removeSlash(
      field.value,
      slash.index,
      slash.index + 1 + slash.query.length
    )
    setSlash(null)
    field.value = text
    field.setSelectionRange(caret, caret)
    if (text === "") {
      turnInto(block.id, type, "")
      return
    }
    save(block.id, text)
    addBlockAfter(block.id, type)
  }

  /**
   * Moves block `id` (and what's nested in it) before or after `targetId`,
   * showing it at once and saving it behind. Moving into another toggle
   * remounts its fields from state, so typed text is kept there first.
   */
  function moveBlock(id: string, targetId: string, placement: DropPlacement) {
    if (!moveBlockInList(blocks, id, targetId, placement)) return
    for (const [pendingId, { text }] of pending.current) {
      rememberText(pendingId, text)
    }
    setBlocks(
      (current) => moveBlockInList(current, id, targetId, placement) ?? current
    )
    run(() => moveBlockAction(id, targetId, placement))
  }

  /**
   * Ctrl/Cmd+Shift+Up or Down: moves block `id` (and what's nested in it)
   * one step past its sibling above or below. Moving the field in the DOM
   * can drop focus, so focus goes back to it with the caret at `caret`.
   */
  function moveBlockStep(
    id: string,
    direction: Direction,
    caret: Focus["caret"]
  ) {
    const step = siblingMoveTarget(blocks, id, direction)
    if (step) moveBlock(id, step.targetId, step.placement)
    setFocus({ id, caret })
  }

  /**
   * Drop-target handlers for a block's row: the top half drops the dragged
   * block above it, the bottom half below it. A block can't go inside
   * itself, so its own rows don't accept the drop.
   */
  function dropTarget(targetId: string) {
    const placementAt = (e: DragEvent<HTMLElement>): DropPlacement => {
      const rect = e.currentTarget.getBoundingClientRect()
      return e.clientY < rect.top + rect.height / 2 ? "before" : "after"
    }
    const accepts = (e: DragEvent<HTMLElement>) =>
      drag !== null &&
      e.dataTransfer.types.includes(BLOCK_DRAG_TYPE) &&
      !wouldMoveInsideItself(blocks, drag.id, targetId)
    return {
      onDragOver(e: DragEvent<HTMLElement>) {
        if (!drag || !accepts(e)) return
        e.preventDefault()
        e.dataTransfer.dropEffect = "move"
        const placement = placementAt(e)
        if (drag.over?.id !== targetId || drag.over.placement !== placement) {
          setDrag({ ...drag, over: { id: targetId, placement } })
        }
      },
      onDrop(e: DragEvent<HTMLElement>) {
        if (!drag || !accepts(e)) return
        e.preventDefault()
        setDrag(null)
        moveBlock(drag.id, targetId, placementAt(e))
      },
    }
  }

  function dragHandle(id: string) {
    return (
      <BlockDragHandle
        blockId={id}
        onDragStart={() => {
          setSlash(null)
          setDrag({ id, over: null })
        }}
        onDragEnd={() => setDrag(null)}
      />
    )
  }

  /** The line showing where the dragged block would land. */
  function dropIndicator(id: string) {
    if (drag?.over?.id !== id) return null
    return (
      <div
        aria-hidden="true"
        className={cn(
          "pointer-events-none absolute inset-x-0 h-0.5 rounded-full bg-primary/70",
          drag.over.placement === "before" ? "-top-[3px]" : "-bottom-[3px]"
        )}
      />
    )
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
  const childrenOf = childrenByParent(blocks)

  function renderBlock(block: BlockSummary): ReactNode {
    const look = blockLook(block.type, numbers.get(block.id))
    const isDone = block.type === "to_do" && block.checked
    const isToggle = block.type === "toggle"
    const open = isToggle && isOpen(block.id)
    const children = childrenOf.get(block.id) ?? []
    const childrenId = `block-children-${block.id}`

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

    // The whole block, with what's nested in it: dragged as one, and the
    // drop line sits above or below all of it.
    const blockProps = {
      "data-block": "",
      className: cn("relative", drag?.id === block.id && "opacity-40"),
    }
    // The block's own row (not its nested blocks): hovering shows the drag
    // handle, and it's where another block can be dropped.
    const rowProps = {
      "data-block-row": "",
      ...dropTarget(block.id),
    }

    if (block.type === "divider") {
      // No text to type, so the divider itself takes focus: Enter adds a
      // text block below it, Backspace or Delete removes it.
      return (
        <div key={block.id} {...blockProps}>
          {dropIndicator(block.id)}
          <div {...rowProps} className="group/row relative">
            {dragHandle(block.id)}
            <div
              ref={fieldRef(block.id)}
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
                const step = moveStepKey(e)
                const direction = dividerArrowDirection(e.key)
                if (step) {
                  e.preventDefault()
                  moveBlockStep(block.id, step, "start")
                } else if (direction && !hasModifier(e)) {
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
          </div>
          {nested}
        </div>
      )
    }

    // Every block keeps the same element structure (the leading slot is
    // just empty), so turning a block into a list item, to-do or toggle
    // doesn't remount its field and lose the text and caret.
    const menuOpen = slash?.blockId === block.id
    const menuItems = menuOpen ? filterSlashMenuItems(slash.query) : []
    // Out of editing, marked-up text shows formatted over its (hidden) text.
    // Code is shown exactly as typed: no slash menu, marks or links.
    const isCode = block.type === "code"
    const showMarks =
      !isCode && editingId !== block.id && hasMarks(block.content)
    const selected = selection?.blockId === block.id ? selection : null
    return (
      <div key={block.id} {...blockProps}>
        {dropIndicator(block.id)}
        <div
          {...rowProps}
          className={cn(
            "group/row relative flex items-start",
            look.rowClassName
          )}
        >
          {dragHandle(block.id)}
          <BlockLeading
            type={block.type}
            marker={look.marker}
            checked={block.checked}
            onCheckedChange={(checked) => setChecked(block.id, checked)}
            open={open}
            onOpenChange={(next) => setToggleOpen([block.id], next)}
            childrenId={childrenId}
          />
          {/* The field and its formatted look share one box. */}
          <div className="relative flex min-w-0 flex-1">
            <textarea
              ref={fieldRef(block.id)}
              aria-label={look.label}
              aria-controls={menuOpen ? slashMenuId : undefined}
              aria-activedescendant={
                menuOpen && menuItems.length > 0
                  ? slashOptionId(slashMenuId, slash.highlight)
                  : undefined
              }
              defaultValue={block.content}
              maxLength={BLOCK_TEXT_MAX_LENGTH}
              rows={1}
              placeholder={look.placeholder}
              spellCheck={isCode ? false : undefined}
              autoCapitalize={isCode ? "off" : undefined}
              autoCorrect={isCode ? "off" : undefined}
              className={cn(
                fieldClass,
                "min-w-0 flex-1",
                look.className,
                isDone && "text-muted-foreground line-through",
                showMarks && "text-transparent"
              )}
              onFocus={() => setEditingId(block.id)}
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
                const caret = field.selectionStart
                if (menuOpen) {
                  const query = slashQuery(field.value, slash.index, caret)
                  if (query === null) setSlash(null)
                  else if (query !== slash.query) {
                    // A new filter highlights its first match.
                    setSlash({ ...slash, query, highlight: 0 })
                  }
                } else if (!isCode) {
                  const index = slashJustTyped(field.value, caret)
                  if (index !== null) {
                    setSlash({
                      blockId: block.id,
                      index,
                      query: "",
                      highlight: 0,
                    })
                  }
                }
                scheduleSave(block.id, field.value)
                trackSelection(block.id, field)
              }}
              onKeyUp={(e) => trackSelection(block.id, e.currentTarget)}
              onMouseUp={(e) => trackSelection(block.id, e.currentTarget)}
              onSelect={(e) => {
                // Moving the caret away from the slash closes the menu.
                const field = e.currentTarget
                trackSelection(block.id, field)
                if (
                  menuOpen &&
                  slashQuery(field.value, slash.index, field.selectionStart) ===
                    null
                ) {
                  setSlash(null)
                }
              }}
              onPaste={(e) => {
                const pasted = e.clipboardData.getData("text/plain")
                if (
                  !isCode &&
                  applyPastedLink(block.id, e.currentTarget, pasted)
                ) {
                  e.preventDefault()
                }
              }}
              onBlur={(e) => {
                save(block.id, e.currentTarget.value)
                // Into the formatting toolbar (to type a link): still editing.
                const to = e.relatedTarget as Element | null
                if (to?.closest(`[${SELECTION_TOOLBAR_ATTR}]`)) return
                stopEditing(block.id)
                if (menuOpen) setSlash(null)
              }}
              onKeyDown={(e) => {
                if (e.nativeEvent.isComposing) return
                const field = e.currentTarget
                const step = moveStepKey(e)
                if (step) {
                  // Takes precedence over selecting to the start or end.
                  e.preventDefault()
                  setSlash(null)
                  moveBlockStep(block.id, step, field.selectionStart)
                  return
                }
                const mark = isCode ? null : markShortcut(e)
                if (mark) {
                  e.preventDefault()
                  applyMark(block.id, field, mark)
                  return
                }
                if (
                  !menuOpen &&
                  !isCode &&
                  linkShortcut(e) &&
                  requestLink(block.id, field)
                ) {
                  e.preventDefault()
                  return
                }
                if (!isCode && openLinkShortcut(e)) {
                  // Alt+Enter in a link opens it; elsewhere it's a plain Enter.
                  const href =
                    field.selectionStart === field.selectionEnd
                      ? linkAt(field.value, field.selectionStart)
                      : null
                  if (href) {
                    e.preventDefault()
                    window.open(href, "_blank", "noopener,noreferrer")
                    return
                  }
                }
                if (menuOpen) {
                  // The open slash menu takes the keys that drive it.
                  const count = menuItems.length
                  if (
                    count > 0 &&
                    (e.key === "ArrowDown" || e.key === "ArrowUp")
                  ) {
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
                    const item = menuItems[slash.highlight]
                    if (item) {
                      e.preventDefault()
                      pickFromSlashMenu(block, field, item.type)
                      return
                    }
                    // Nothing matches: close the menu and let the key through.
                    setSlash(null)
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
                } else if (e.key === "Enter" && isCode) {
                  // Enter and Shift+Enter fall through to the browser, which
                  // adds a line inside the code; Ctrl/Cmd+Enter leaves it.
                  if (e.ctrlKey || e.metaKey) {
                    e.preventDefault()
                    save(block.id, field.value)
                    addBlockAfter(block.id)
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
            {showMarks && (
              // Screen readers read the field; clicks fall through to it.
              <div
                aria-hidden="true"
                data-marks=""
                className={cn(
                  fieldClass,
                  "pointer-events-none absolute inset-0 overflow-hidden [overflow-wrap:anywhere] whitespace-pre-wrap",
                  look.className,
                  isDone && "text-muted-foreground line-through"
                )}
              >
                <MarkedText text={block.content} />
              </div>
            )}
            {selected && !menuOpen && !isCode && (
              <SelectionToolbar
                // Each Ctrl/Cmd+K remounts it asking for a URL.
                key={selected.linkRequest ?? 0}
                startLinking={(selected.linkRequest ?? 0) > 0}
                active={activeMarks(
                  selected.text,
                  selected.start,
                  selected.end
                )}
                canLink={canLinkSelection(
                  selected.text,
                  selected.start,
                  selected.end
                )}
                onMark={(mark) => {
                  const field = textField(block.id)
                  if (!field) return
                  field.focus()
                  applyMark(block.id, field, mark)
                }}
                onLink={(url) => applyToolbarLink(block.id, url)}
                onDismiss={() => refocusField(block.id)}
                onLeave={(to) => {
                  if (to === fields.current.get(block.id)) return
                  stopEditing(block.id)
                }}
              />
            )}
          </div>
          {menuOpen && (
            <SlashMenu
              id={slashMenuId}
              items={menuItems}
              highlight={slash.highlight}
              onHighlight={(highlight) => setSlash({ ...slash, highlight })}
              onPick={(type) => {
                const field = textField(block.id)
                if (field) pickFromSlashMenu(block, field, type)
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
      onDragLeave={(e) => {
        // Off the blocks altogether: no drop line, nothing would move.
        if (drag?.over && !e.currentTarget.contains(e.relatedTarget as Node)) {
          setDrag({ ...drag, over: null })
        }
      }}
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
