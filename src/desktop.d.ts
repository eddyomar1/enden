import type { Lab } from './simulation/lab.ts'

declare global {
  interface Window {
    endenDesktop?: {
      load(): Promise<Lab | null>
      save(snapshot: Lab): Promise<void>
    }
  }
}
export {}
