/**
 * JSON implementation of ISettingsRepository (local development — DATA_BACKEND=json).
 * Files: public/data/money-transfer-fee-config.json, public/data/bill-payment-fee-config.json
 */
import { promises as fs } from 'fs'
import { join } from 'path'
import {
  defaultBillPaymentFees,
  defaultMoneyTransferFees,
  type BillPaymentFeeConfig,
  type ISettingsRepository,
  type MoneyTransferFeeConfig,
} from './settings.repository'

export class SettingsJsonRepository implements ISettingsRepository {
  private mtFile: string
  private bpFile: string

  /** @param basePath folder with the JSON files (default `public/data`; tests pass a temp folder) */
  constructor(private basePath: string = join(process.cwd(), 'public', 'data')) {
    this.mtFile = join(basePath, 'money-transfer-fee-config.json')
    this.bpFile = join(basePath, 'bill-payment-fee-config.json')
  }

  /** File content, or null when the file does not exist yet or cannot be parsed */
  private async read<T>(file: string): Promise<T | null> {
    try {
      return JSON.parse(await fs.readFile(file, 'utf-8')) as T
    } catch {
      return null
    }
  }

  private async write<T>(file: string, data: T): Promise<T> {
    await fs.mkdir(this.basePath, { recursive: true })
    await fs.writeFile(file, JSON.stringify(data, null, 2), 'utf-8')
    return data
  }

  async getMoneyTransferFees(): Promise<MoneyTransferFeeConfig> {
    return (await this.read<MoneyTransferFeeConfig>(this.mtFile)) ?? defaultMoneyTransferFees()
  }

  async saveMoneyTransferFees(config: MoneyTransferFeeConfig): Promise<MoneyTransferFeeConfig> {
    return this.write(this.mtFile, config)
  }

  async getBillPaymentFees(): Promise<BillPaymentFeeConfig> {
    return (await this.read<BillPaymentFeeConfig>(this.bpFile)) ?? defaultBillPaymentFees()
  }

  async saveBillPaymentFees(config: BillPaymentFeeConfig): Promise<BillPaymentFeeConfig> {
    return this.write(this.bpFile, config)
  }
}
