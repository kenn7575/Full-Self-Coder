// Checks for Server Action arguments, which arrive from the client untyped.

/** Whether `value` can be an id: a non-empty string. */
export function isId(value: unknown): value is string {
  return typeof value === "string" && value !== ""
}
