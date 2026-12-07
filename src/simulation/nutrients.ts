import { bearingTo, destinationAt, distanceKm } from './geography.ts'
import { PRIMORDIAL_RADIUS_KM } from './terrain.ts'
import type { Point } from './terrain.ts'

export const nutrientZoneColor = '#b4edbd'
export const nutrientLifetime = 300
export const nutrientFadeDays = 100
export const nutrientMergeBonus = 0.10

export type NutrientZone = Point & { id: number; initial: number; remaining: number; expires: number; radiusKm: number }
export type NutrientCycle = {
  zones: readonly NutrientZone[]
  nextId: number
}

export function createNutrientCycle(): NutrientCycle {
  return { zones: [], nextId: 1 }
}

function zoneRadius(points: number) {
  return 0.7 + 0.55 * Math.sqrt(points / 50)
}

export function recordDecomposition(cycle: NutrientCycle, point: Point, day: number, points: number) {
  if (points <= 0) return undefined
  let zone: NutrientZone = {
    ...point, id: cycle.nextId++, initial: points, remaining: points,
    expires: day + nutrientLifetime, radiusKm: zoneRadius(points),
  }
  const mergedIds: number[] = []
  let zones = [...cycle.zones]
  for (let index = 0; index < zones.length;) {
    const neighbor = zones[index]
    const contact = distanceKm(zone, neighbor, PRIMORDIAL_RADIUS_KM)
      <= nutrientZoneRadius(zone, day) + nutrientZoneRadius(neighbor, day)
    if (!contact) {
      index++
      continue
    }
    const total = zone.remaining + neighbor.remaining
    const center = destinationAt(zone, bearingTo(zone, neighbor),
      distanceKm(zone, neighbor, PRIMORDIAL_RADIUS_KM) * neighbor.remaining / total, PRIMORDIAL_RADIUS_KM)
    const radiusKm = Math.hypot(nutrientZoneRadius(zone, day), nutrientZoneRadius(neighbor, day))
      * Math.sqrt(1 + nutrientMergeBonus)
    mergedIds.push(zone.id, neighbor.id)
    zone = {
      ...center, id: cycle.nextId++, initial: total * (1 + nutrientMergeBonus),
      remaining: total * (1 + nutrientMergeBonus), radiusKm, expires: day + nutrientLifetime,
    }
    zones.splice(index, 1)
    index = 0
  }
  cycle.zones = [...zones, zone]
  return { zone, mergedIds: [...new Set(mergedIds)] }
}

export function advanceNutrientCycle(cycle: NutrientCycle, day: number) {
  const expired = cycle.zones.filter(({ expires }) => day >= expires)
  if (expired.length) cycle.zones = cycle.zones.filter(({ expires }) => day < expires)
  return { expired }
}

export function nutrientZoneStrength(zone: NutrientZone, day: number) {
  return Math.min(zone.remaining / zone.initial, Math.max(0, Math.min(1, (zone.expires - day) / nutrientFadeDays)))
}

export function nutrientZoneRadius(zone: NutrientZone, day: number) {
  return zone.radiusKm * Math.sqrt(nutrientZoneStrength(zone, day))
}

export function spendNutrients(cycle: NutrientCycle, id: number, amount: number) {
  const zone = cycle.zones.find((entry) => entry.id === id)
  if (!zone || amount <= 0) return undefined
  const remaining = Math.max(0, zone.remaining - amount)
  const updated = remaining <= 1e-9 ? null : { ...zone, remaining }
  cycle.zones = updated === null
    ? cycle.zones.filter((entry) => entry.id !== id)
    : cycle.zones.map((entry) => entry.id === id ? updated : entry)
  return updated
}
