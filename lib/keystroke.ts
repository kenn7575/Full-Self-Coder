// The parts of a keyboard event that shortcut helpers read (client-safe).
// React and DOM keyboard events both fit, and tests can pass plain objects.

export type Keystroke = {
  key: string
  ctrlKey: boolean
  metaKey: boolean
  shiftKey: boolean
  altKey: boolean
}

/** Just the modifier keys of a keystroke. */
export type Modifiers = Omit<Keystroke, "key">
