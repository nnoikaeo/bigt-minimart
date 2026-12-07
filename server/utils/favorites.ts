/**
 * Order for a new favorite in a tab (MT + BP): one after the highest order there, so a new
 * favorite always goes last — counting the items would reuse an order after a delete (BUG-061).
 */
export function nextFavoriteOrder(tabItems: readonly { order?: number }[]): number {
  return tabItems.reduce((max, f) => Math.max(max, Number(f.order) || 0), 0) + 1
}
