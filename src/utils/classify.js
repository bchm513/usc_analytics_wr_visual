import { WR_KEYS, SLOT_KEYS } from '../constants/field.js'

/**
 * Maps a play row to one of the four position buckets:
 *   BOUNDARY_WR | BOUNDARY_SLOT | FIELD_WR | FIELD_SLOT
 * Returns null if the row doesn't belong to any tracked group.
 */
export function classifyPosition(row) {
  const { hash, position: pos } = row

  if (hash === 'C') return null
  if (!WR_KEYS.has(pos) && !SLOT_KEYS.has(pos)) return null

  const isWR   = WR_KEYS.has(pos)
  const isLeft = pos.startsWith('L') || pos.startsWith('SL')
  const isBoundary = (hash === 'L' && isLeft) || (hash === 'R' && !isLeft)

  if (isBoundary) return isWR ? 'BOUNDARY_WR' : 'BOUNDARY_SLOT'
  else            return isWR ? 'FIELD_WR'    : 'FIELD_SLOT'
}