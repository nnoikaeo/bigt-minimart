/**
 * Daily Sales rules shared by the JSON and Firestore repositories
 * (docs/DEVELOPMENT/PRODUCTION_LAUNCH_PLAN.md, PR 4).
 */
import type { DailySalesEntry } from '~/types/repositories'

export type NewDailySalesInput = Omit<DailySalesEntry, 'id' | 'submittedAt'>

export function newSaleId(): string {
  return `sales-${Date.now()}-${Math.random().toString(36).slice(2, 11)}`
}

export function saleNotFound(id: string): Error {
  return new Error(`Sale with ID ${id} not found`)
}

/** A new entry: new id, submittedAt = updatedAt = now, not approved yet */
export function newSale(sale: NewDailySalesInput, id: string = newSaleId()): DailySalesEntry {
  const now = new Date().toISOString()
  const entry: DailySalesEntry = {
    id,
    date: sale.date,
    cashierId: sale.cashierId,
    cashierName: sale.cashierName,
    expectedCash: sale.expectedCash ?? 0,
    expectedQR: sale.expectedQR ?? 0,
    expectedBank: sale.expectedBank ?? 0,
    expectedGovernment: sale.expectedGovernment ?? 0,
    posData: sale.posData,
    differences: sale.differences,
    cashReconciliation: sale.cashReconciliation,
    auditDetails: sale.auditDetails,
    total: sale.total,
    status: sale.status,
    submittedBy: sale.submittedBy,
    submittedAt: now,
    auditedAt: sale.auditedAt,
    auditedBy: sale.auditedBy,
    approvedAt: undefined,
    approvedBy: undefined,
    updatedAt: now,
  }
  validateSale(entry)
  return entry
}

/**
 * Merge `updates` into `existing`: id and submittedAt never change, a field missing (or
 * undefined) in `updates` keeps its value, updatedAt = now.
 */
export function updatedSale(existing: DailySalesEntry, updates: Partial<DailySalesEntry>): DailySalesEntry {
  const entry: DailySalesEntry = {
    ...existing,
    ...updates,
    id: existing.id,
    date: updates.date ?? existing.date,
    cashierId: updates.cashierId ?? existing.cashierId,
    cashierName: updates.cashierName ?? existing.cashierName,
    expectedCash: updates.expectedCash ?? existing.expectedCash,
    expectedQR: updates.expectedQR ?? existing.expectedQR,
    expectedBank: updates.expectedBank ?? existing.expectedBank,
    expectedGovernment: updates.expectedGovernment ?? existing.expectedGovernment,
    posData: updates.posData ?? existing.posData,
    differences: updates.differences ?? existing.differences,
    cashReconciliation: updates.cashReconciliation ?? existing.cashReconciliation,
    auditDetails: updates.auditDetails ?? existing.auditDetails,
    total: updates.total ?? existing.total,
    status: updates.status ?? existing.status,
    submittedBy: updates.submittedBy ?? existing.submittedBy,
    submittedAt: existing.submittedAt,
    auditedAt: updates.auditedAt ?? existing.auditedAt,
    auditedBy: updates.auditedBy ?? existing.auditedBy,
    approvedAt: updates.approvedAt ?? existing.approvedAt,
    approvedBy: updates.approvedBy ?? existing.approvedBy,
    updatedAt: new Date().toISOString(),
  }
  validateSale(entry)
  return entry
}

/** Throws when required fields are missing or amounts are negative */
export function validateSale(sale: DailySalesEntry): void {
  if (!sale.date) throw new Error('Date is required')
  if (!sale.cashierId) throw new Error('Cashier ID is required')
  if (!sale.cashierName) throw new Error('Cashier name is required')
  if (!sale.posData) throw new Error('posData is required')

  const total = sale.posData.cash + sale.posData.qr + sale.posData.bank + sale.posData.government
  if (total < 0) throw new Error('Total sales cannot be negative')
  if (sale.cashReconciliation && sale.cashReconciliation.actualAmount < 0) {
    throw new Error('Actual cash cannot be negative')
  }
}

/** File order: entries are appended in submittedAt order */
export function bySubmittedAt(a: DailySalesEntry, b: DailySalesEntry): number {
  return String(a.submittedAt ?? '').localeCompare(String(b.submittedAt ?? '')) || a.id.localeCompare(b.id)
}

/** YYYY-MM-DD dates compare as strings */
export function inDateRange(sale: DailySalesEntry, startDate: string, endDate: string): boolean {
  return sale.date >= startDate && sale.date <= endDate
}
