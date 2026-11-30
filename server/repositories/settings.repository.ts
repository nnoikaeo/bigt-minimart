/**
 * Settings Repository Interface — fee configurations for Money Transfer and Bill Payment.
 *
 * JSON:      public/data/{money-transfer,bill-payment}-fee-config.json
 * Firestore: settings/moneyTransferFees, settings/billPaymentFees
 *
 * When nothing is saved yet, both implementations return the defaults below.
 */

export interface FeeTier {
  id: number
  label: string
  minAmount: number
  maxAmount: number
  fee: number
}

export interface MoneyTransferFeeConfig {
  tiers: FeeTier[]
  updatedAt: string | null
  updatedBy: string | null
}

export interface BillPaymentFeeConfig {
  billTypes: Record<string, { label: string; tiers: FeeTier[] }>
  updatedAt: string | null
  updatedBy: string | null
}

export interface ISettingsRepository {
  /** Saved config, or DEFAULT_MONEY_TRANSFER_FEES when none is saved */
  getMoneyTransferFees(): Promise<MoneyTransferFeeConfig>
  /** Replace the whole config; returns what was saved */
  saveMoneyTransferFees(config: MoneyTransferFeeConfig): Promise<MoneyTransferFeeConfig>
  /** Saved config, or DEFAULT_BILL_PAYMENT_FEES when none is saved */
  getBillPaymentFees(): Promise<BillPaymentFeeConfig>
  /** Replace the whole config; returns what was saved */
  saveBillPaymentFees(config: BillPaymentFeeConfig): Promise<BillPaymentFeeConfig>
}

const DEFAULT_TIERS: FeeTier[] = [
  { id: 1, label: '1 – 999',        minAmount: 1,    maxAmount: 999,   fee: 10 },
  { id: 2, label: '1,000 – 3,999',  minAmount: 1000, maxAmount: 3999,  fee: 20 },
  { id: 3, label: '4,000 – 6,999',  minAmount: 4000, maxAmount: 6999,  fee: 30 },
  { id: 4, label: '7,000 – 10,000', minAmount: 7000, maxAmount: 10000, fee: 40 },
]

/** Fresh copy each call so callers cannot change the shared defaults */
export function defaultMoneyTransferFees(): MoneyTransferFeeConfig {
  return {
    tiers: DEFAULT_TIERS.map(t => ({ ...t })),
    updatedAt: null,
    updatedBy: null,
  }
}

/** Fresh copy each call so callers cannot change the shared defaults */
export function defaultBillPaymentFees(): BillPaymentFeeConfig {
  const tiers = () => DEFAULT_TIERS.map(t => ({ ...t }))
  return {
    billTypes: {
      utility: { label: 'สาธารณูปโภค (ค่าน้ำ/ค่าไฟ)', tiers: tiers() },
      telecom: { label: 'ค่าโทรศัพท์/อินเทอร์เน็ต', tiers: tiers() },
      loan:    { label: 'สินเชื่อ (บัตรเครดิต/ผ่อนสินค้า)', tiers: tiers() },
      other:   { label: 'อื่นๆ', tiers: tiers() },
    },
    updatedAt: null,
    updatedBy: null,
  }
}
