// Loose type stubs for vitest, used by `nuxt typecheck` (tests are type-checked as `any`).
// Add a name here when a test imports a new vitest export.
declare module 'vitest' {
  export const describe: any
  export const it: any
  export const expect: any
  export const beforeAll: any
  export const beforeEach: any
  export const afterAll: any
  export const afterEach: any
  export const vi: any
}
