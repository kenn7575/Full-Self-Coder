/**
 * A position for a block placed between `before` and `after` (either may be
 * null at the start or end of the page). Positions are floats so an insert
 * never needs to renumber its neighbours.
 */
export function positionBetween(
  before: number | null,
  after: number | null
): number {
  if (before === null && after === null) return 1
  if (before === null) return (after as number) - 1
  if (after === null) return before + 1
  return (before + after) / 2
}
