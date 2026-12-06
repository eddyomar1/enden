import { clamp, longitudeDelta, PLANET_RADIUS_KM, WORLD_HEIGHT, WORLD_WIDTH, wrapLongitude } from './terrain.ts'
import type { Point } from './terrain.ts'

const turn = 2 * Math.PI
const latitudeAt = (y: number) => Math.asin(clamp(1 - 2 * y / WORLD_HEIGHT, -1, 1))
const longitudeAt = (x: number) => x / WORLD_WIDTH * turn

export function latitudeSeparationKm(a: Point, b: Point, radius = PLANET_RADIUS_KM) {
  return Math.abs(a.y - b.y) * 2 * radius / WORLD_HEIGHT
}

export function distanceKm(a: Point, b: Point, radius = PLANET_RADIUS_KM) {
  const sinA = 1 - 2 * a.y / WORLD_HEIGHT
  const sinB = 1 - 2 * b.y / WORLD_HEIGHT
  const cosA = Math.sqrt(Math.max(0, 1 - sinA * sinA))
  const cosB = Math.sqrt(Math.max(0, 1 - sinB * sinB))
  const longitude = longitudeAt(longitudeDelta(a.x, b.x))
  // Chord length remains precise over short distances and across the wrapped meridian.
  const dx = cosA - cosB * Math.cos(longitude)
  const dy = sinA - sinB
  const dz = cosB * Math.sin(longitude)
  return 2 * radius * Math.asin(Math.min(1, Math.sqrt(dx * dx + dy * dy + dz * dz) / 2))
}

export function bearingTo(a: Point, b: Point) {
  const first = latitudeAt(a.y)
  const second = latitudeAt(b.y)
  const delta = longitudeAt(longitudeDelta(a.x, b.x))
  return Math.atan2(Math.sin(delta) * Math.cos(second),
    Math.cos(first) * Math.sin(second) - Math.sin(first) * Math.cos(second) * Math.cos(delta))
}

export function destinationAt(origin: Point, bearing: number, kilometers: number, radius = PLANET_RADIUS_KM): Point {
  const distance = kilometers / radius
  const lat = latitudeAt(origin.y)
  const north = clamp(Math.sin(lat) * Math.cos(distance) + Math.cos(lat) * Math.sin(distance) * Math.cos(bearing), -1, 1)
  const delta = Math.atan2(Math.sin(bearing) * Math.sin(distance) * Math.cos(lat), Math.cos(distance) - Math.sin(lat) * north)
  return { x: wrapLongitude(origin.x + delta / turn * WORLD_WIDTH), y: (1 - north) * WORLD_HEIGHT / 2 }
}
