import { distanceKm } from './geography.ts'
import { PRIMORDIAL_RADIUS_KM } from './terrain.ts'
import type { Point } from './terrain.ts'

export const nutrientZoneColor = '#b4edbd'
export const nutrientDelay = 500
export const bodiesPerZone = 3
export const nutrientLifetime = 300
export const nutrientFadeDays = 100
const accumulationWindow = 240
const clusterRadiusKm = 4

type Cluster = Point & { bodies: number; points: number; updated: number }
type PendingZone = Point & { id: number; opens: number; points: number }
export type NutrientZone = Point & { id: number; initial: number; remaining: number; expires: number; radiusKm: number }
export type NutrientCycle = {
  clusters: readonly Cluster[]
  pending: readonly PendingZone[]
  zones: readonly NutrientZone[]
  nextId: number
}

export function createNutrientCycle(): NutrientCycle {
  return { clusters: [], pending: [], zones: [], nextId: 1 }
}

export function recordDecomposition(cycle: NutrientCycle, point: Point, day: number, points: number) {
  if (points <= 0) return
  let nearest = -1
  let closest = clusterRadiusKm
  for (const [index, cluster] of cycle.clusters.entries()) {
    if (day - cluster.updated > accumulationWindow) continue
    const separation = distanceKm(point, cluster, PRIMORDIAL_RADIUS_KM)
    if (separation > closest) continue
    closest = separation
    nearest = index
  }
  const previous = cycle.clusters[nearest]
  const cluster = previous
    ? { ...previous, bodies: previous.bodies + 1, points: previous.points + points, updated: day }
    : { x: point.x, y: point.y, bodies: 1, points, updated: day }
  if (cluster.bodies >= bodiesPerZone) {
    cycle.clusters = cycle.clusters.filter((_, index) => index !== nearest)
    cycle.pending = [...cycle.pending, {
      id: cycle.nextId++, x: cluster.x, y: cluster.y, opens: day + nutrientDelay, points: cluster.points,
    }]
  } else {
    cycle.clusters = nearest < 0 ? [...cycle.clusters, cluster]
      : cycle.clusters.map((entry, index) => index === nearest ? cluster : entry)
  }
}

export function advanceNutrientCycle(cycle: NutrientCycle, day: number) {
  if (cycle.clusters.some(({ updated }) => day - updated > accumulationWindow)) {
    cycle.clusters = cycle.clusters.filter(({ updated }) => day - updated <= accumulationWindow)
  }
  const expired = cycle.zones.filter(({ expires }) => day >= expires)
  if (expired.length) cycle.zones = cycle.zones.filter(({ expires }) => day < expires)
  const activated = cycle.pending.filter(({ opens }) => day >= opens).map(({ id, x, y, points, opens }): NutrientZone => ({
    id, x, y, initial: points, remaining: points, expires: opens + nutrientLifetime,
    radiusKm: 4.5 + Math.min(3, points / 1200),
  }))
  if (activated.length) {
    cycle.pending = cycle.pending.filter(({ opens }) => day < opens)
    cycle.zones = [...cycle.zones, ...activated]
  }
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
