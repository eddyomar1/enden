import { bearingTo, destinationAt, distanceKm } from './geography.ts'
import { PRIMORDIAL_RADIUS_KM } from './terrain.ts'
import type { Point } from './terrain.ts'

export const nutrientZoneColor = '#b4edbd'
export const nutrientLifetime = 300
export const nutrientFadeDays = 100
export const nutrientMergeBonus = 0.10
export const nutrientZoneMaxPoints = 2000
export const nutrientMinDriftKmPerDay = 10
export const nutrientMaxDriftKmPerDay = 150
export const nutrientDelayDays = 500

export type NutrientZone = Point & { id: number; initial: number; remaining: number; expires: number; radiusKm: number;
  isolated?: boolean; driftBearing?: number; driftKmPerDay?: number; lastMovedDay?: number }
export type PendingNutrients = Point & { points: number; opens: number }
export type NutrientCycle = {
  zones: readonly NutrientZone[]
  pending: readonly PendingNutrients[]
  nextId: number
}

export function createNutrientCycle(): NutrientCycle {
  return { zones: [], pending: [], nextId: 1 }
}

function zoneRadius(points: number) {
  return 0.7 + 0.55 * Math.sqrt(points / 50)
}

function splitOverflow(cycle: NutrientCycle, zone: NutrientZone, day: number, randomAngle: () => number): NutrientZone[] {
  if (zone.remaining <= nutrientZoneMaxPoints) return [zone]
  const angle = randomAngle() * Math.PI * 2
  const half = zone.remaining / 2
  const radiusKm = zone.radiusKm / Math.sqrt(2)
  const offset = radiusKm * 0.5
  return [angle, angle + Math.PI].flatMap((bearing) => splitOverflow(cycle, {
    ...zone, ...destinationAt(zone, bearing, offset, PRIMORDIAL_RADIUS_KM),
    id: cycle.nextId++, initial: half, remaining: half, radiusKm,
    isolated: true, driftBearing: bearing,
    driftKmPerDay: nutrientMinDriftKmPerDay + randomAngle() * (nutrientMaxDriftKmPerDay - nutrientMinDriftKmPerDay),
    lastMovedDay: day,
  }, day, randomAngle))
}

export function recordDecomposition(cycle: NutrientCycle, point: Point, day: number, points: number) {
  if (points <= 0) return undefined
  const pending = { x: point.x, y: point.y, points, opens: day + nutrientDelayDays }
  cycle.pending = [...(cycle.pending ?? []), pending]
  return pending
}

function activateDeposit(cycle: NutrientCycle, point: Point, day: number, points: number,
  randomAngle: () => number, existing?: NutrientZone) {
  let zone: NutrientZone = existing ?? {
    x: point.x, y: point.y, id: cycle.nextId++, initial: points, remaining: points,
    expires: day + nutrientLifetime, radiusKm: zoneRadius(points),
  }
  const mergedIds: number[] = []
  let zones = [...cycle.zones]
  for (let index = 0; zone.remaining <= nutrientZoneMaxPoints && index < zones.length;) {
    const neighbor = zones[index]
    const contact = !neighbor.isolated && distanceKm(zone, neighbor, PRIMORDIAL_RADIUS_KM)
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
  const createdZones = splitOverflow(cycle, zone, day, randomAngle)
  for (const created of createdZones) {
    if (created.driftBearing === undefined) created.driftBearing = randomAngle() * Math.PI * 2
    if (created.driftKmPerDay === undefined) created.driftKmPerDay = nutrientMinDriftKmPerDay
      + randomAngle() * (nutrientMaxDriftKmPerDay - nutrientMinDriftKmPerDay)
    created.lastMovedDay = day
  }
  cycle.zones = [...zones, ...createdZones]
  return { zone: createdZones[0], zones: createdZones, split: createdZones.length > 1,
    mergedIds: [...new Set(mergedIds)] }
}

export function advanceNutrientCycle(cycle: NutrientCycle, day: number, randomAngle: () => number = Math.random) {
  const expired = cycle.zones.filter(({ expires }) => day >= expires)
  cycle.zones = cycle.zones.filter(({ expires }) => day < expires)
    .flatMap((zone) => splitOverflow(cycle, zone, day, randomAngle)).map((zone) => {
    if (zone.driftBearing === undefined) return { ...zone, driftBearing: randomAngle() * Math.PI * 2,
      driftKmPerDay: nutrientMinDriftKmPerDay + randomAngle() * (nutrientMaxDriftKmPerDay - nutrientMinDriftKmPerDay), lastMovedDay: day }
    const elapsed = Math.max(0, day - (zone.lastMovedDay ?? day))
    return elapsed ? { ...zone, ...destinationAt(zone, zone.driftBearing,
      elapsed * (zone.driftKmPerDay ?? nutrientMinDriftKmPerDay), PRIMORDIAL_RADIUS_KM), lastMovedDay: day } : zone
  })
  const activated: ReturnType<typeof activateDeposit>[] = []
  while (true) {
    const first = cycle.zones.findIndex((zone, index) => !zone.isolated && cycle.zones.some((other, otherIndex) =>
      otherIndex > index && !other.isolated && distanceKm(zone, other, PRIMORDIAL_RADIUS_KM)
        <= nutrientZoneRadius(zone, day) + nutrientZoneRadius(other, day)))
    if (first < 0) break
    const existing = cycle.zones[first]
    cycle.zones = cycle.zones.filter((_, index) => index !== first)
    activated.push(activateDeposit(cycle, existing, day, existing.remaining, randomAngle, existing))
  }
  const due = (cycle.pending ?? []).filter(({ opens }) => opens <= day)
  cycle.pending = (cycle.pending ?? []).filter(({ opens }) => opens > day)
  for (const deposit of due) activated.push(activateDeposit(cycle, deposit, day, deposit.points, randomAngle))
  return { expired, activated }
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
