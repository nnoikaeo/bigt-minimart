/**
 * Firestore implementation of ISettingsRepository (firebase-admin — DATA_BACKEND=firestore).
 * Documents: settings/moneyTransferFees, settings/billPaymentFees (whole config per document).
 */
import { resolveFirestore, type FirestoreSource } from './firestore-source'
import {
  defaultBillPaymentFees,
  defaultMoneyTransferFees,
  type BillPaymentFeeConfig,
  type ISettingsRepository,
  type MoneyTransferFeeConfig,
} from './settings.repository'

export const SETTINGS_COLLECTION = 'settings'
export const MONEY_TRANSFER_FEES_DOC = 'moneyTransferFees'
export const BILL_PAYMENT_FEES_DOC = 'billPaymentFees'

export class SettingsFirestoreRepository implements ISettingsRepository {
  constructor(private source: FirestoreSource) {}

  private async doc(id: string) {
    const db = await resolveFirestore(this.source)
    return db.collection(SETTINGS_COLLECTION).doc(id)
  }

  private async read<T>(id: string): Promise<T | null> {
    const snap = await (await this.doc(id)).get()
    return snap.exists ? (snap.data() as T) : null
  }

  private async write<T extends object>(id: string, config: T): Promise<T> {
    await (await this.doc(id)).set(config)
    return config
  }

  async getMoneyTransferFees(): Promise<MoneyTransferFeeConfig> {
    return (await this.read<MoneyTransferFeeConfig>(MONEY_TRANSFER_FEES_DOC)) ?? defaultMoneyTransferFees()
  }

  async saveMoneyTransferFees(config: MoneyTransferFeeConfig): Promise<MoneyTransferFeeConfig> {
    return this.write(MONEY_TRANSFER_FEES_DOC, config)
  }

  async getBillPaymentFees(): Promise<BillPaymentFeeConfig> {
    return (await this.read<BillPaymentFeeConfig>(BILL_PAYMENT_FEES_DOC)) ?? defaultBillPaymentFees()
  }

  async saveBillPaymentFees(config: BillPaymentFeeConfig): Promise<BillPaymentFeeConfig> {
    return this.write(BILL_PAYMENT_FEES_DOC, config)
  }
}
