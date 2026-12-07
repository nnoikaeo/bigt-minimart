import { describe, expect, it } from 'vitest'
import { nextFavoriteOrder } from '~/server/utils/favorites'

describe('nextFavoriteOrder (BUG-061)', () => {
  it('starts at 1 in an empty tab', () => {
    expect(nextFavoriteOrder([])).toBe(1)
  })

  it('goes after the highest order, not after the count (orders left by deletes)', () => {
    // 04/04/2569 data: orders 2 and 4 — the count (2) + 1 = 3 would land between them
    expect(nextFavoriteOrder([{ order: 2 }, { order: 4 }])).toBe(5)
    expect(nextFavoriteOrder([{ order: 2 }])).toBe(3)
  })

  it('ignores a missing order', () => {
    expect(nextFavoriteOrder([{}, { order: 1 }])).toBe(2)
  })
})
