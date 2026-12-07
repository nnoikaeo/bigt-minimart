/**
 * Guard: every write route (POST / PUT / DELETE / PATCH) of the finance services
 * checks login + role with requireServerRole BEFORE its `try` (a check inside `try`
 * can be turned into a 500 by the catch — BUG-058), and routes that change a day's
 * data check the day status (BUG-037). Routes that read and then write run their body in
 * repo.runInTransaction, with the day-status check inside the unit (launch plan PR 2–3).
 * Every other route — GETs included — requires login too (launch plan PR 5, D6): see the
 * "every API route" block at the end.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'
import { describe, it, expect } from 'vitest'

const ROOT = join(__dirname, '../../../server/api')
const SERVICES = ['money-transfer', 'bill-payment']
const WRITE_ROUTE = /\.(post|put|delete|patch)\.ts$/

type Role = 'manager' | 'auditor' | 'owner'
type DayAction = 'record' | 'step1' | 'step2' | 'audit' | 'approve' | null

/**
 * Route (relative to the service folder) → required role group + day-status action +
 * whether it reads then writes (must use runInTransaction)
 */
const EXPECTED: Record<string, { role: Role; day: DayAction; unit: boolean }> = {
  'balances/opening.post.ts': { role: 'manager', day: 'record', unit: true },
  'favorites/index.post.ts': { role: 'manager', day: null, unit: true },
  'favorites/[id].put.ts': { role: 'manager', day: null, unit: false },
  'favorites/[id].delete.ts': { role: 'manager', day: null, unit: false },
  'summaries/[date]/init.post.ts': { role: 'manager', day: null, unit: true },
  'summaries/[date]/complete-step1.post.ts': { role: 'manager', day: 'step1', unit: true },
  'summaries/[date]/complete-step2.post.ts': { role: 'manager', day: 'step2', unit: true },
  'summaries/[date]/audit.post.ts': { role: 'auditor', day: 'audit', unit: true },
  'summaries/[date]/approve.post.ts': { role: 'owner', day: 'approve', unit: true },
  'transactions/index.post.ts': { role: 'manager', day: 'record', unit: true },
  'transactions/[id].put.ts': { role: 'manager', day: 'record', unit: true },
  'transactions/[id].delete.ts': { role: 'manager', day: 'record', unit: true },
  'transactions/[id]/complete.post.ts': { role: 'manager', day: 'record', unit: true },
  'transactions/[id]/status.put.ts': { role: 'manager', day: 'record', unit: true },
  'migrate-status.post.ts': { role: 'owner', day: null, unit: true }, // bill-payment only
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

      it(`${name} ${expected.unit ? 'runs its body in runInTransaction' : 'is a single repository call'}`, () => {
        const unit = source.indexOf('.runInTransaction(')
        if (!expected.unit) {
          expect(unit).toBe(-1)
          return
        }
        expect(unit).toBeGreaterThan(-1)
        if (expected.day) expect(source.indexOf('assertDayStatus(')).toBeGreaterThan(unit)
      })
    }
  }
})

/**
 * Daily Sales (launch plan PR 4): routes that read then write run their body in
 * runInTransaction. Login + permission checks: see "every API route" below (PR 5).
 */
describe('daily-sales write routes run in runInTransaction', () => {
  const dir = join(ROOT, 'daily-sales')
  const SALES_UNITS = ['index.post.ts', '[id].put.ts', '[id].delete.ts', '[id]/approve.post.ts']

  it('every write route is listed', () => {
    const routes = listFiles(dir).filter(f => WRITE_ROUTE.test(f)).map(f => relative(dir, f).replace(/\\/g, '/'))
    expect(routes.sort()).toEqual([...SALES_UNITS].sort())
  })

  for (const key of SALES_UNITS) {
    it(`daily-sales/${key} uses runInTransaction`, () => {
      expect(readFileSync(join(dir, key), 'utf-8')).toContain('getSalesRepository().runInTransaction(')
    })
  }
})

/**
 * Every route under server/api checks login before its `try` (launch plan PR 5, D6), so no
 * route answers without a verified ID token:
 * - GET routes: `await requireServerAuth(event)` (any signed-in user) or a stricter check
 * - MT / BP write routes: the finance block above
 * - other write routes: the check listed in OTHER_WRITE_ROUTES
 */
const OTHER_WRITE_ROUTES: Record<string, string> = {
  'access-control/roles/[id]/permissions.put.ts': 'requireServerRole(event, ADMIN_ROLES)',
  'access-control/users/index.post.ts': 'requireServerRole(event, ADMIN_ROLES)',
  'access-control/users/[id].put.ts': 'requireServerRole(event, ADMIN_ROLES)',
  'access-control/users/[id].delete.ts': 'requireServerRole(event, ADMIN_ROLES)',
  'admin/migrate-bill-payment-status.post.ts': 'requireServerRole(event, ADMIN_ROLES)',
  'settings/money-transfer-fees.put.ts': 'requireServerRole(event, ADMIN_ROLES)',
  'settings/bill-payment-fees.put.ts': 'requireServerRole(event, ADMIN_ROLES)',
  'sidebar/pages/[pageKey].put.ts': 'requireServerRole(event, ADMIN_ROLES)',
  'users/index.post.ts': 'requireServerRole(event, ADMIN_ROLES)',
  'users/[id].put.ts': 'requireServerRole(event, ADMIN_ROLES)',
  'users/[id].delete.ts': 'requireServerRole(event, ADMIN_ROLES)',
  'daily-sales/index.post.ts': 'requireServerPermission(event, PERMISSIONS.CREATE_SALES)',
  'daily-sales/[id].put.ts': 'requireServerPermission(event, PERMISSIONS.EDIT_SALES)',
  'daily-sales/[id].delete.ts': 'requireServerPermission(event, PERMISSIONS.DELETE_SALES)',
  'daily-sales/[id]/approve.post.ts': 'requireServerPermission(event, PERMISSIONS.APPROVE_SALES)',
}

const ANY_GUARD = /await requireServer(Auth|Role|Permission)\(event/

describe('every API route requires login before its try', () => {
  const all = listFiles(ROOT).filter(f => f.endsWith('.ts'))

  for (const file of all) {
    const key = relative(ROOT, file).replace(/\\/g, '/')
    const source = readFileSync(file, 'utf-8')
    const firstTry = source.indexOf('try {')
    const beforeTry = (index: number) => firstTry === -1 || index < firstTry
    const isFinance = SERVICES.some(s => key.startsWith(`${s}/`))

    if (!WRITE_ROUTE.test(file)) {
      it(`${key} checks login before try`, () => {
        const match = ANY_GUARD.exec(source)
        expect(match, 'add `await requireServerAuth(event)` as the first line of the handler').not.toBeNull()
        expect(beforeTry(match!.index)).toBe(true)
      })
      continue
    }

    if (isFinance) continue // checked in the finance block above

    it(`${key} calls ${OTHER_WRITE_ROUTES[key] ?? '(not listed)'} before try`, () => {
      const expected = OTHER_WRITE_ROUTES[key]
      expect(expected, `add ${key} to OTHER_WRITE_ROUTES`).toBeDefined()
      const call = source.indexOf(`await ${expected}`)
      expect(call).toBeGreaterThan(-1)
      expect(beforeTry(call)).toBe(true)
    })
  }

  it('lists only routes that exist', () => {
    const keys = all.map(f => relative(ROOT, f).replace(/\\/g, '/'))
    for (const key of Object.keys(OTHER_WRITE_ROUTES)) expect(keys).toContain(key)
  })
})
