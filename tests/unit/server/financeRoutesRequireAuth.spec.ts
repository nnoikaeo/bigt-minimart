/**
 * Guard: every write route (POST / PUT / DELETE / PATCH) of the finance services
 * checks login + role with requireServerRole BEFORE its `try` (a check inside `try`
 * can be turned into a 500 by the catch — BUG-058), and routes that change a day's
 * data check the day status (BUG-037). GET routes are intentionally not checked.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'
import { describe, it, expect } from 'vitest'

const ROOT = join(__dirname, '../../../server/api')
const SERVICES = ['money-transfer', 'bill-payment']
const WRITE_ROUTE = /\.(post|put|delete|patch)\.ts$/

type Role = 'manager' | 'auditor' | 'owner'
type DayAction = 'record' | 'step1' | 'step2' | 'audit' | 'approve' | null

/** Route (relative to the service folder) → required role group + day-status action */
const EXPECTED: Record<string, { role: Role; day: DayAction }> = {
  'balances/opening.post.ts': { role: 'manager', day: 'record' },
  'favorites/index.post.ts': { role: 'manager', day: null },
  'favorites/[id].put.ts': { role: 'manager', day: null },
  'favorites/[id].delete.ts': { role: 'manager', day: null },
  'summaries/[date]/init.post.ts': { role: 'manager', day: null },
  'summaries/[date]/complete-step1.post.ts': { role: 'manager', day: 'step1' },
  'summaries/[date]/complete-step2.post.ts': { role: 'manager', day: 'step2' },
  'summaries/[date]/audit.post.ts': { role: 'auditor', day: 'audit' },
  'summaries/[date]/approve.post.ts': { role: 'owner', day: 'approve' },
  'transactions/index.post.ts': { role: 'manager', day: 'record' },
  'transactions/[id].put.ts': { role: 'manager', day: 'record' },
  'transactions/[id].delete.ts': { role: 'manager', day: 'record' },
  'transactions/[id]/complete.post.ts': { role: 'manager', day: 'record' },
  'transactions/[id]/status.put.ts': { role: 'manager', day: 'record' },
  'migrate-status.post.ts': { role: 'owner', day: null }, // bill-payment only
}

function listFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = join(dir, name)
    return statSync(full).isDirectory() ? listFiles(full) : [full]
  })
}

describe('finance write routes require login, role and day status', () => {
  for (const service of SERVICES) {
    const routes = listFiles(join(ROOT, service)).filter(f => WRITE_ROUTE.test(f))

    it(`${service} has write routes to check`, () => {
      expect(routes.length).toBeGreaterThan(0)
    })

    for (const file of routes) {
      const key = relative(join(ROOT, service), file).replace(/\\/g, '/')
      const name = `${service}/${key}`
      const source = readFileSync(file, 'utf-8')
      const expected = EXPECTED[key]

      it(`${name} is listed in this guard`, () => {
        expect(expected, `add ${key} to EXPECTED`).toBeDefined()
      })
      if (!expected) continue

      it(`${name} calls requireServerRole(event, FINANCE_ROLES.${expected.role}) before try`, () => {
        const call = source.indexOf(`await requireServerRole(event, FINANCE_ROLES.${expected.role})`)
        expect(call).toBeGreaterThan(-1)
        const firstTry = source.indexOf('try {')
        if (firstTry > -1) expect(call).toBeLessThan(firstTry)
      })

      it(`${name} ${expected.day ? `checks day status '${expected.day}'` : 'has no day-status check'}`, () => {
        if (expected.day) expect(source).toContain(`assertDayStatus('${expected.day}'`)
        else expect(source).not.toContain('assertDayStatus(')
      })
    }
  }
})
