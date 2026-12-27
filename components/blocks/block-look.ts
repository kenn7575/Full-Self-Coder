import { headingLevel } from "@/lib/block-content"

export type BlockLook = {
  /** Accessible name of the block's text field. */
  label: string
  placeholder: string
  /** Type styles added to the text field. */
  className: string
  /** Text shown before a list item ("•" or "3."); null for other kinds. */
  marker: string | null
  /** Styles for the whole row (leading marker and field), e.g. a callout box. */
  rowClassName?: string
}

/**
 * How a block kind looks in the editor. `listNumber` is the item's number
 * within its numbered list (see `listNumbers`).
 */
export function blockLook(type: string, listNumber?: number): BlockLook {
  if (type === "to_do") {
    return { label: "To-do", placeholder: "To-do", className: "", marker: null }
  }
  if (type === "toggle") {
    return {
      label: "Toggle",
      placeholder: "Toggle",
      className: "",
      marker: null,
    }
  }
  if (type === "quote") {
    return {
      label: "Quote",
      placeholder: "Quote",
      className: "rounded-none border-l-[3px] border-foreground pl-3",
      marker: null,
    }
  }
  if (type === "callout") {
    return {
      label: "Callout",
      placeholder: "Callout",
      className: "",
      marker: "💡",
      rowClassName: "rounded-md bg-muted px-2 py-1.5",
    }
  }
  if (type === "code") {
    return {
      label: "Code",
      placeholder: "Code",
      className: "rounded-md bg-muted px-3 py-2 font-mono text-sm",
      marker: null,
    }
  }
  if (type === "divider") {
    return { label: "Divider", placeholder: "", className: "", marker: null }
  }
  if (type === "bulleted_list") {
    return {
      label: "Bulleted list item",
      placeholder: "List",
      className: "",
      marker: "•",
    }
  }
  if (type === "numbered_list") {
    return {
      label: `Numbered list item ${listNumber ?? 1}`,
      placeholder: "List",
      className: "",
      marker: `${listNumber}.`,
    }
  }
  switch (headingLevel(type)) {
    case 1:
      return {
        label: "Heading 1",
        placeholder: "Heading 1",
        className: "mt-6 text-3xl leading-tight font-bold",
        marker: null,
      }
    case 2:
      return {
        label: "Heading 2",
        placeholder: "Heading 2",
        className: "mt-4 text-2xl leading-tight font-semibold",
        marker: null,
      }
    case 3:
      return {
        label: "Heading 3",
        placeholder: "Heading 3",
        className: "mt-2 text-xl leading-snug font-semibold",
        marker: null,
      }
    default:
      return {
        label: "Text block",
        placeholder:
          'Type something… (# heading, - list, [] to-do, > toggle, " quote, ! callout, ``` code, --- divider)',
        className: "",
        marker: null,
      }
  }
}
