import { stats } from './vitals.ts'
import type { VitalBody } from './vitals.ts'
import { distanceKm } from './geography.ts'
import { nutrientFadeDays } from './nutrients.ts'
import { PRIMORDIAL_RADIUS_KM, soupRegion } from './terrain.ts'
import type { Point } from './terrain.ts'
import type { BlobAnimal } from './world.ts'
import { ancestralBlobBody, blobBodyPerformance } from './blobBody.ts'

export type BlobMode = 'female' | 'male' | 'asexual'
export const minBlobFounders = 500
export const maxBlobFounders = 1500
export const blobPopulationLimit = 1650
export const breedingCosts: Record<BlobMode, number> = { female: 10, male: 40, asexual: 60 }
export const soupEndDay = 100
export const sexualBlobMutationMultiplier = 2
export const maxTolerance = 100
export const musclePointsPerAllele = 100
export const peacefulCompatibility = 69
export const clashDamage = 15
export const corpseLifetime = 100
export const corpseMeals = 5

export const elements = {
  soup: { name: 'Nutrientes de la Sopa', color: '#f6cf7d', food: 12, damage: 1.2 },
  biofilm: { name: 'Biofilm', color: '#7ee6a3', food: 9, damage: 1.4 },
  salt: { name: 'Sales minerales', color: '#aabcea', food: 0, damage: 6 },
  vent: { name: 'Surgencia termal', color: '#f58f73', food: 0, damage: 9 },
  corpse: { name: 'Cadáver de Blob', color: '#e0b39c', food: 20, damage: 12 },
  biteCorpse: { name: 'Cadáver de Bite', color: '#f0a67d', food: 20, damage: 12 },
  bit: { name: 'Bit (larva)', color: '#f3d686', food: 60, damage: 6 },
} as const

export type ElementId = keyof typeof elements
export type Patch = Point & { element: Exclude<ElementId, 'corpse' | 'biteCorpse' | 'bit'>; radiusKm: number; label?: string; endDay?: number; refuge?: boolean }
export const primordialPatches: readonly Patch[] = [
  { ...soupRegion, element: 'soup', label: 'Sopa' },
  { x: 795, y: 380, radiusKm: 22, element: 'biofilm', label: 'Banco lejano oriental', endDay: 200 },
  { x: 188, y: 164, radiusKm: 18, element: 'biofilm', label: 'Banco lejano occidental', endDay: 300 },
  { x: 514, y: 189, radiusKm: 11.4, element: 'biofilm', label: 'Banco boreal', endDay: 400 },
  { x: 355, y: 321, radiusKm: 8.3, element: 'biofilm', label: 'Banco suroccidental', endDay: 500 },
  { x: 390, y: 251, radiusKm: 5.9, element: 'biofilm', label: 'Banco noroccidental', endDay: 600 },
  { x: 464, y: 311, radiusKm: 8.6, element: 'biofilm', label: 'Banco suroriental', endDay: 700 },
  { x: 442, y: 279, radiusKm: 6.3, element: 'biofilm', label: 'Banco oriental', endDay: 800 },
  { x: 427, y: 275, radiusKm: 2.6, element: 'biofilm', label: 'Refugio de la Sopa', refuge: true, endDay: 1000 },
  { x: 458, y: 295, radiusKm: 3.0, element: 'biofilm', label: 'Refugio suroriental', refuge: true, endDay: 1150 },
  { x: 411, y: 311, radiusKm: 5.6, element: 'salt', label: 'Llanura salina', endDay: 900 },
  { x: 442, y: 248, radiusKm: 5.7, element: 'vent', label: 'Surgencias termales', endDay: 1000 },
  { x: 572, y: 390, radiusKm: 13, element: 'vent', endDay: 1000 },
]

export type Tolerance = { value: number; days: number; lastDay: number | null; lastDamage: number }
export type Physiology = { seed: number; tolerances: Partial<Record<ElementId, Tolerance>> }
export type Corpse = { id: number; expires: number; eaters: number[]; reservedBy?: number }
export type BlobEncounter = { other: number; day: number; compatibility: number; damage: number; attackReceived: number; attackDealt: number }

export function isOpenBlobAllele(species: string, locus: number) {
  return species === 'blob' && (locus === 0 || locus === 1 || locus === 4)
}

export function blobTraits(blob: Pick<BlobAnimal, 'genome' | 'body' | 'bodyPerformance' | 'generation'> & VitalBody & { nutrientGrowthCycles?: number }) {
  const { genome: [a, b], body = ancestralBlobBody, bodyPerformance, generation } = blob
  const widthGene = a[0] / 2 + b[0] / 2
  const tailGene = a[1] / 2 + b[1] / 2
  const scale = Math.max(1, widthGene, tailGene)
  const tail = (1 + tailGene / scale - widthGene / scale) / 2
  const torso = 1 - tail
  const rawMuscle = (a[4] ?? 0) / 2 + (b[4] ?? 0) / 2
  const muscle = Math.min(1, rawMuscle)
  const muscleGrowth = muscle + Math.log(Math.max(1, rawMuscle))
  const widthGrowth = Math.log(Math.max(1, widthGene))
  const tailGrowth = Math.log(Math.max(1, tailGene))
  const performance = bodyPerformance ?? blobBodyPerformance(body)
  const nutrientVolume = 1.0025 ** (blob.nutrientGrowthCycles ?? 0)
  return {
    torso,
    tail,
    capacity: (80 + 40 * torso) * (1 + 0.4 * widthGrowth) * stats(blob).stamina * nutrientVolume,
    lengthGrowth: 1 + 0.35 * widthGrowth + 0.45 * tailGrowth,
    thicknessGrowth: (1 + 0.65 * widthGrowth) * Math.sqrt(nutrientVolume),
    nutrientVolume,
    volumeSpeedFactor: 1 / Math.sqrt(nutrientVolume),
    energyPerKm: generation === 1 ? 0.5 : 2 * (1 - 0.30 * tail) * performance.energy,
    swimFactor: performance.speed,
    bodyMassFactor: performance.mass,
    muscle,
    musclePoints: rawMuscle * musclePointsPerAllele,
    attackChance: 0.08 * muscle ** 2,
    attackDamage: 12 * muscleGrowth,
    territoryKm: Math.min(Math.PI * PRIMORDIAL_RADIUS_KM, 30 + 270 * (1 - muscle) ** 2),
    resistance: 0.20 * muscle,
    biteCounterChance: 0.25 * muscle,
    biteCounterDamage: 12 * muscleGrowth,
    biteEscapeChance: 1 - (1 - 0.30 * muscle) * (1 - 0.35 * tail),
    sizeBonus: 0.0025 * muscleGrowth,
    maintenance: 3.1 + 1.35 * torso + 0.60 * muscleGrowth + 0.8 * widthGrowth + performance.maintenance,
  }
}

export function blobTailFraction(tail: number) {
  return 0.27 + tail * 0.22
}

export function canAttack(attacker: BlobMode, target: BlobMode) {
  return attacker === 'asexual' ? target !== 'asexual' : target === 'asexual' || target === attacker
}

export function soupNutrients(day: number) {
  return Math.max(0, 1 - day / soupEndDay)
}

export function patchStrength(patch: Patch, day: number) {
  if (patch.element === 'soup') return soupNutrients(day)
  if (patch.refuge && day === 0) return 0
  return patch.endDay === undefined ? 1 : Math.max(0, Math.min(1, (patch.endDay - day) / nutrientFadeDays))
}

export function patchRadiusKm(patch: Patch, day: number) {
  return patch.radiusKm * Math.sqrt(patchStrength(patch, day))
}

export function blobRegion(point: Point) {
  return distanceKm(point, soupRegion, PRIMORDIAL_RADIUS_KM) <= soupRegion.radiusKm ? 'Sopa' : 'Océano primordial'
}

export function createPhysiology(seed: number, id: number, founder = false): Physiology {
  const initial = (value: number): Tolerance => ({ value, days: 0, lastDay: null, lastDamage: 0 })
  return {
    seed: seed ^ Math.imul(id, 0x9e3779b1),
    tolerances: founder ? { soup: initial(maxTolerance), biofilm: initial(70) } : {},
  }
}

function innate(physiology: Physiology, element: ElementId) {
  if (element === 'bit') return 50
  let hash = physiology.seed
  for (const char of element) hash = Math.imul(hash ^ char.charCodeAt(0), 0x85ebca6b)
  hash = Math.imul(hash ^ (hash >>> 16), 0x7feb352d)
  hash = Math.imul(hash ^ (hash >>> 15), 0x846ca68b)
  return (hash ^ (hash >>> 16)) >>> 31
}

export function expose(physiology: Physiology, element: ElementId, day: number, baseDamage: number, resistance = 0) {
  const previous = physiology.tolerances[element]
  if (previous?.lastDay === day) return { physiology, damage: 0 }
  const value = previous
    ? Math.min(maxTolerance, previous.value + (previous.lastDay === null ? 0 : 0.25))
    : innate(physiology, element)
  const damage = baseDamage * (1 - value / maxTolerance) * (1 - resistance)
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

export function blobCompatibility(first: BlobAnimal, second: BlobAnimal) {
  const [a, b] = first.genome
  const [c, d] = second.genome
  let distance = 0
  for (let locus = 0; locus < a.length; locus++) {
    const scale = Math.max(1, a[locus], b[locus], c[locus], d[locus])
    const aligned = Math.abs(a[locus] - c[locus]) / scale + Math.abs(b[locus] - d[locus]) / scale
    const swapped = Math.abs(a[locus] - d[locus]) / scale + Math.abs(b[locus] - c[locus]) / scale
    distance += Math.min(aligned, swapped)
  }
  const similarity = (1 - distance / (2 * a.length)) * 100
  return Math.round(similarity * 1e8) / 1e8
}

function robustness(blob: BlobAnimal) {
  const [a, b] = blob.genome
  const traits = a.reduce((sum, allele, locus) => sum + Math.min(1, allele) + Math.min(1, b[locus]), 0) * 100 / (2 * a.length)
  const ids = Object.keys(elements) as ElementId[]
  const tolerances = ids.reduce((sum, id) => sum + (blob.physiology.tolerances[id]?.value ?? 0), 0) / ids.length
  return (traits + tolerances) / 2
}

export function blobClash(first: BlobAnimal, second: BlobAnimal) {
  const compatibility = blobCompatibility(first, second)
  if (compatibility > peacefulCompatibility) return { compatibility, loser: null }
  const difference = robustness(first) - robustness(second)
  const loser = Math.abs(difference) < 1e-9 ? null : difference < 0 ? first.id : second.id
  return { compatibility, loser }
}
