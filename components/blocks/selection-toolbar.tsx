"use client"

import { BoldIcon, CodeIcon, ItalicIcon, LinkIcon } from "lucide-react"
import { type FocusEvent, type MouseEvent, useState } from "react"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Toggle } from "@/components/ui/toggle"
import type { Mark } from "@/lib/text-marks"

const MARK_BUTTONS: {
  mark: Mark
  label: string
  key: string
  Icon: typeof BoldIcon
}[] = [
  { mark: "bold", label: "Bold", key: "B", Icon: BoldIcon },
  { mark: "italic", label: "Italic", key: "I", Icon: ItalicIcon },
  { mark: "code", label: "Code", key: "E", Icon: CodeIcon },
]

/** Marks the toolbar to keep focus (and the selection) in the text field. */
export const SELECTION_TOOLBAR_ATTR = "data-selection-toolbar"

// Clicking a button mustn't move focus off the field, or the text field's
// selection would no longer show.
const keepFocus = (e: MouseEvent) => e.preventDefault()

/**
 * The formatting toolbar that floats above a block while some of its text
 * is selected: bold, italic and code toggles (pressed when the selection
 * already has the mark) and a link button that asks for a URL. `onLink`
 * returns false when the URL is refused. `onDismiss` hands focus back to
 * the text field; `onLeave` is focus going somewhere else altogether.
 * `startLinking` opens it already asking for a URL (Ctrl/Cmd+K).
 */
export function SelectionToolbar({
  active,
  canLink,
  startLinking = false,
  onMark,
  onLink,
  onDismiss,
  onLeave,
}: {
  active: Record<Mark, boolean>
  canLink: boolean
  startLinking?: boolean
  onMark: (mark: Mark) => void
  onLink: (url: string) => boolean
  onDismiss: () => void
  onLeave: (to: Element | null) => void
}) {
  const [linking, setLinking] = useState(startLinking && canLink)
  const [url, setUrl] = useState("")
  const [invalid, setInvalid] = useState(false)

  function onBlur(e: FocusEvent<HTMLDivElement>) {
    const to = e.relatedTarget as Element | null
    if (to && e.currentTarget.contains(to)) return
    setLinking(false)
    onLeave(to)
  }

  return (
    <div
      {...{ [SELECTION_TOOLBAR_ATTR]: "" }}
      role="toolbar"
      aria-label="Text formatting"
      onBlur={onBlur}
      className="absolute bottom-full left-0 z-50 mb-1 flex items-center gap-0.5 rounded-lg bg-popover p-1 text-popover-foreground shadow-md ring-1 ring-foreground/10"
    >
      {linking ? (
        <form
          className="flex items-center gap-1"
          onSubmit={(e) => {
            e.preventDefault()
            if (onLink(url)) setLinking(false)
            else setInvalid(true)
          }}
        >
          <Input
            autoFocus
            aria-label="Link URL"
            aria-invalid={invalid}
            placeholder="Paste or type a link"
            value={url}
            onChange={(e) => {
              setUrl(e.target.value)
              setInvalid(false)
            }}
            onKeyDown={(e) => {
              if (e.key !== "Escape") return
              e.preventDefault()
              setLinking(false)
              onDismiss()
            }}
            className="w-56"
          />
          <Button type="submit" size="sm" disabled={url.trim() === ""}>
            Link
          </Button>
        </form>
      ) : (
        <>
          {MARK_BUTTONS.map(({ mark, label, key, Icon }) => (
            <Toggle
              key={mark}
              aria-label={label}
              title={`${label} (Ctrl+${key})`}
              pressed={active[mark]}
              onPressedChange={() => onMark(mark)}
              onMouseDown={keepFocus}
            >
              <Icon />
            </Toggle>
          ))}
          <Button
            variant="ghost"
            size="icon"
            aria-label="Link"
            title="Link (Ctrl+K)"
            disabled={!canLink}
            onMouseDown={keepFocus}
            onClick={() => {
              setUrl("")
              setInvalid(false)
              setLinking(true)
            }}
          >
            <LinkIcon />
          </Button>
        </>
      )}
    </div>
  )
}
