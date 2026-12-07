import type { DailySalesEntry, ISalesRepository } from '~/types/repositories'

/** The entry, or a 404 error when the id is unknown (the repository throws "… not found") */
export async function getSaleOr404(repo: ISalesRepository, id: string): Promise<DailySalesEntry> {
  try {
    return await repo.getById(id)
  } catch (error) {
    if (error instanceof Error && error.message.includes('not found')) {
      throw createError({ statusCode: 404, message: 'Sales entry not found' })
    }
    throw error
  }
}
