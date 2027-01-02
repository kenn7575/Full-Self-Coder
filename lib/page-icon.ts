// Pure page-icon helpers, safe to import from client components.

/** Longest stored icon, in UTF-16 code units; real emoji are far shorter. */
export const PAGE_ICON_MAX_LENGTH = 32

const INVALID = { error: "Choose a single emoji." } as const

// A pictographic emoji, or a flag (a pair of regional indicator letters).
const EMOJI = /\p{Extended_Pictographic}|\p{Regional_Indicator}{2}/u

const segmenter = new Intl.Segmenter(undefined, { granularity: "grapheme" })

/**
 * Validates a page icon. Null or empty means "no icon"; anything else must be
 * exactly one emoji (one grapheme, so ZWJ sequences, skin tones and flags
 * count as one).
 */
export function parsePageIcon(
  raw: unknown
): { icon: string | null } | { error: string } {
  if (raw === null) return { icon: null }
  if (typeof raw !== "string") return INVALID
  const icon = raw.trim()
  if (icon === "") return { icon: null }
  if (icon.length > PAGE_ICON_MAX_LENGTH) return INVALID
  const graphemes = [...segmenter.segment(icon)]
  if (graphemes.length !== 1 || !EMOJI.test(icon)) return INVALID
  return { icon }
}

/** The emoji offered in the icon picker, each with an accessible name. */
export const PAGE_ICON_CHOICES: readonly { emoji: string; label: string }[] = [
  { emoji: "📝", label: "Memo" },
  { emoji: "📄", label: "Page" },
  { emoji: "📚", label: "Books" },
  { emoji: "📌", label: "Pushpin" },
  { emoji: "📅", label: "Calendar" },
  { emoji: "✅", label: "Check mark" },
  { emoji: "💡", label: "Light bulb" },
  { emoji: "🎯", label: "Target" },
  { emoji: "🚀", label: "Rocket" },
  { emoji: "⭐", label: "Star" },
  { emoji: "🔥", label: "Fire" },
  { emoji: "❤️", label: "Heart" },
  { emoji: "🏠", label: "House" },
  { emoji: "💼", label: "Briefcase" },
  { emoji: "📈", label: "Chart" },
  { emoji: "💰", label: "Money bag" },
  { emoji: "🛠️", label: "Tools" },
  { emoji: "🐛", label: "Bug" },
  { emoji: "🧪", label: "Test tube" },
  { emoji: "🎨", label: "Palette" },
  { emoji: "🎵", label: "Music" },
  { emoji: "📷", label: "Camera" },
  { emoji: "✈️", label: "Airplane" },
  { emoji: "🌍", label: "Globe" },
  { emoji: "🌱", label: "Seedling" },
  { emoji: "☕", label: "Coffee" },
  { emoji: "🍕", label: "Pizza" },
  { emoji: "🏃", label: "Runner" },
  { emoji: "🎉", label: "Party popper" },
  { emoji: "🔒", label: "Lock" },
  { emoji: "🤝", label: "Handshake" },
  { emoji: "👋", label: "Waving hand" },
]
