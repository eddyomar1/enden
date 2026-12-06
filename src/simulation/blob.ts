import { distanceKm } from './geography.ts'
import { PRIMORDIAL_RADIUS_KM, soupRegion } from './terrain.ts'
import type { Point } from './terrain.ts'

export type BlobMode = 'female' | 'male' | 'asexual'
export const founderModes: Record<BlobMode, number> = { female: 5, male: 5, asexual: 10 }
export const breedingCosts: Record<BlobMode, number> = { female: 10, male: 40, asexual: 60 }
export const soupEndDay = 100

export const elements = {
  soup: { name: 'Nutrientes de la Sopa', color: '#f6cf7d', food: 12, damage: 1.2 },
  biofilm: { name: 'Biofilm', color: '#7ee6a3', food: 9, damage: 1.4 },
  salt: { name: 'Sales minerales', color: '#aabcea', food: 0, damage: 6 },
  vent: { name: 'Surgencia termal', color: '#f58f73', food: 0, damage: 9 },
  blob: { name: 'Contacto con otro Blob', color: '#8ce7c5', food: 0, damage: 1.3 },
} as const

export type ElementId = keyof typeof elements
type Patch = Point & { element: Exclude<ElementId, 'blob'>; radiusKm: number; label?: string }
export const primordialPatches: readonly Patch[] = [
  { ...soupRegion, element: 'soup', label: 'Sopa' },
  { x: 442, y: 279, radiusKm: 6.3, element: 'biofilm', label: 'Banco de biofilm' },
  { x: 390, y: 251, radiusKm: 5.9, element: 'biofilm' },
  { x: 464, y: 311, radiusKm: 8.6, element: 'biofilm' },
  { x: 355, y: 321, radiusKm: 8.3, element: 'biofilm' },
  { x: 514, y: 189, radiusKm: 11.4, element: 'biofilm' },
  { x: 188, y: 164, radiusKm: 18, element: 'biofilm' },
  { x: 795, y: 380, radiusKm: 22, element: 'biofilm' },
  { x: 411, y: 311, radiusKm: 5.6, element: 'salt', label: 'Llanura salina' },
  { x: 442, y: 248, radiusKm: 5.7, element: 'vent', label: 'Surgencias termales' },
  { x: 572, y: 390, radiusKm: 13, element: 'vent' },
]

export type Tolerance = { value: number; days: number; lastDay: number | null; lastDamage: number }
export type Physiology = { seed: number; tolerances: Partial<Record<ElementId, Tolerance>> }

export function soupNutrients(day: number) {
  return Math.max(0, 1 - day / soupEndDay)
}

export function patchStrength(patch: Patch, day: number) {
  return patch.element === 'soup' ? soupNutrients(day) : 1
}

export function blobRegion(point: Point) {
  return distanceKm(point, soupRegion, PRIMORDIAL_RADIUS_KM) <= soupRegion.radiusKm ? 'Sopa' : 'Océano primordial'
}

export function createPhysiology(seed: number, id: number): Physiology {
  return { seed: seed ^ Math.imul(id, 0x9e3779b1), tolerances: {} }
}

function innate(physiology: Physiology, element: ElementId) {
  let hash = physiology.seed
  for (const char of element) hash = Math.imul(hash ^ char.charCodeAt(0), 0x85ebca6b)
  hash = Math.imul(hash ^ (hash >>> 16), 0x7feb352d)
  hash = Math.imul(hash ^ (hash >>> 15), 0x846ca68b)
  return (hash ^ (hash >>> 16)) >>> 31
}

export function expose(physiology: Physiology, element: ElementId, day: number, baseDamage: number) {
  const previous = physiology.tolerances[element]
  if (previous?.lastDay === day) return { physiology, damage: 0 }
  const value = previous
    ? Math.min(1, previous.value + (previous.lastDay === null ? 0 : 0.25))
    : innate(physiology, element)
  const damage = baseDamage * (1 - value)
  const entry = { value, days: (previous?.days ?? 0) + 1, lastDay: day, lastDamage: damage }
  return { physiology: { ...physiology, tolerances: { ...physiology.tolerances, [element]: entry } }, damage }
}

export function inheritTolerance(child: Physiology, mother: Physiology, father?: Physiology): Physiology {
  const tolerances: Physiology['tolerances'] = {}
  for (const id of Object.keys(elements) as ElementId[]) {
    const first = mother.tolerances[id]
    const second = father?.tolerances[id]
    if (!first && !second) continue
    const maternal = first?.value ?? innate(mother, id)
    const value = father ? (maternal + (second?.value ?? innate(father, id))) / 2 : maternal
    tolerances[id] = { value, days: 0, lastDay: null, lastDamage: 0 }
  }
  return { ...child, tolerances }
}
