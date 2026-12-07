import { clamp, WORLD_HEIGHT, WORLD_WIDTH } from './terrain.ts'
import type { Point } from './terrain.ts'

export const DAYS_PER_SEASON = 30
const daysPerYear = DAYS_PER_SEASON * 4
const summerExtent = 32
const autumnExtent = 75
const winterExtent = 114

// Both caps follow the simulation's shared four-season calendar.
export function polarIceExtent(day: number) {
  const phase = ((day % daysPerYear) + daysPerYear) % daysPerYear / DAYS_PER_SEASON
  if (phase < 1) return Math.round(winterExtent + (summerExtent - winterExtent) * phase)
  if (phase < 2) return summerExtent
  if (phase < 3) return Math.round(summerExtent + (autumnExtent - summerExtent) * (phase - 2))
  return Math.round(autumnExtent + (winterExtent - autumnExtent) * (phase - 3))
}

export function polarIceEdge(x: number, extent: number, south: boolean) {
  const angle = x / WORLD_WIDTH * Math.PI * 2 + (south ? 1.8 : 0)
  return extent + 5 * Math.sin(angle * 3) + 2 * Math.cos(angle * 7)
}

export function coldTolerance(massKg: number, isBlob: boolean) {
  const massResponse = massKg / (massKg + 0.009)
  return isBlob ? 0.52 + 0.40 * massResponse : 0.28 * massResponse
}

export function polarColdDamage(point: Point, day: number, tolerance: number) {
  const south = point.y > WORLD_HEIGHT / 2
  const fromPole = south ? WORLD_HEIGHT - point.y : point.y
  const edge = polarIceEdge(point.x, polarIceExtent(day), south)
  const exposure = clamp(1 - fromPole / (edge + 12), 0, 1)
  return 12 * exposure * (1 - tolerance)
}
