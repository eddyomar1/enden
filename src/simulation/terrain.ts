export const WORLD_WIDTH = 1000
export const WORLD_HEIGHT = 540
export const WORLD_AREA_KM2 = 500_000
export const PLANET_RADIUS_KM = Math.sqrt(WORLD_AREA_KM2 / (4 * Math.PI))
export const PRIMORDIAL_AREA_KM2 = 30_000
export const PRIMORDIAL_RADIUS_KM = Math.sqrt(PRIMORDIAL_AREA_KM2 / (4 * Math.PI))
export const KM_PER_UNIT = Math.sqrt(WORLD_AREA_KM2 / (WORLD_WIDTH * WORLD_HEIGHT))
export const SHORELINE = 0.012

export type Habitat = 'land' | 'sea'

export const zones = {
  forest: { name: 'Bosque Alto', island: 'bruma', habitat: 'land', x: 334, y: 170, spreadX: 182, spreadY: 106, rain: 72, temperature: 20 },
  valley: { name: 'Valle de Bruma', island: 'bruma', habitat: 'land', x: 370, y: 336, spreadX: 182, spreadY: 106, rain: 64, temperature: 23 },
  island: { name: 'Isla del Junco', island: 'junco', habitat: 'land', x: 804, y: 296, spreadX: 116, spreadY: 103, rain: 53, temperature: 25 },
  nacre: { name: 'Isla de Nácar', island: 'nacre', habitat: 'land', x: 759, y: 88, spreadX: 120, spreadY: 65, rain: 62, temperature: 19 },
  ocean: { name: 'Mar de Enden', island: null, habitat: 'sea', x: WORLD_WIDTH / 2, y: WORLD_HEIGHT / 2, spreadX: WORLD_WIDTH / 2, spreadY: WORLD_HEIGHT / 2, rain: 0, temperature: 22 },
} as const

export type ZoneId = keyof typeof zones
export type Point = { x: number; y: number }
export const foundingRegion = { name: 'Costa de Bruma', x: 374, y: 432, radiusKm: 48 } as const
export const soupRegion = { name: 'Sopa', x: 412, y: 279, radiusKm: 4.2 } as const
export const zoneIds = Object.keys(zones) as ZoneId[]

export function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value))
}

function island(x: number, y: number, rx: number, ry: number, tilt: number, phase: number) {
  return { x, y, rx, ry, cos: Math.cos(tilt), sin: Math.sin(tilt), phase, extent: 1.35 * Math.max(rx, ry) }
}

export type IslandShape = ReturnType<typeof island>

const bruma = island(352, 264, 257, 187, -0.29, 0.8)
const junco = island(zones.island.x, zones.island.y, 132, 107, 0.31, 3.3)
const nacre = island(zones.nacre.x, zones.nacre.y, 131, 59, -0.23, 1.9)

export const primordialIslands = [
  { ...island(70, 350, 35, 33, -0.3, 0.8), name: 'Isla de Basalto' },
  { ...island(580, 85, 43, 29, 0.4, 3.3), name: 'Isla Boreal' },
  { ...island(915, 210, 37, 43, -0.2, 1.9), name: 'Isla del Arrecife' },
]

export const equatorialArchipelago = {
  name: 'Archipiélago Ecuatorial',
  x: 604,
  y: WORLD_HEIGHT / 2,
  islands: [
    island(533, 268, 10.4, 8.5, -0.3, 1.2),
    island(559, 272, 11.4, 9.7, 0.3, 2.7),
    island(589, 266, 10.5, 8.5, -0.2, 0.5),
    island(616, 271, 11.5, 9.6, 0.2, 3.1),
    island(646, 268, 11, 8.5, -0.25, 1.5),
    island(673, 272, 10.3, 7.8, 0.35, 2.3),
  ],
}

const primordialLand = [...primordialIslands, ...equatorialArchipelago.islands]

export function primordialTerrainHeight(x: number, y: number) {
  let height = -1
  for (const shape of primordialLand) {
    if (Math.abs(x - shape.x) > shape.extent || Math.abs(y - shape.y) > shape.extent) continue
    height = Math.max(height, islandTerrainHeight(x, y, shape))
  }
  return height
}

export function islandTerrainHeight(x: number, y: number, shape: IslandShape) {
  return islandHeight(x, y, shape) + roughnessAt(x, y)
}

function islandHeight(x: number, y: number, shape: IslandShape) {
  const dx = x - shape.x
  const dy = y - shape.y
  const nx = (dx * shape.cos + dy * shape.sin) / shape.rx
  const ny = (dy * shape.cos - dx * shape.sin) / shape.ry
  const angle = Math.atan2(ny, nx)
  const radius = Math.hypot(nx, ny)
  const shoreline = 1 + 0.13 * Math.sin(angle * 3 + shape.phase)
    + 0.095 * Math.cos(angle * 5 - shape.phase)
    + 0.048 * Math.sin(angle * 9 + 1.5)
    + 0.023 * Math.cos(angle * 17 + shape.phase)
  return 1 - radius / shoreline
}

function roughnessAt(x: number, y: number) {
  return Math.sin(x * 0.096 + y * 0.045) * Math.sin(y * 0.099 - x * 0.032) * 0.016
}

export function terrainHeight(x: number, y: number) {
  return Math.max(islandHeight(x, y, bruma), islandHeight(x, y, junco), islandHeight(x, y, nacre))
    + roughnessAt(x, y)
}

export function depthAt(x: number, y: number) {
  return clamp((SHORELINE - terrainHeight(x, y)) / 0.8, 0, 1)
}

export function onLand(x: number, y: number) {
  return terrainHeight(x, y) > SHORELINE
}

export function wrapLongitude(x: number) {
  if (x >= 0 && x < WORLD_WIDTH) return x
  return ((x % WORLD_WIDTH) + WORLD_WIDTH) % WORLD_WIDTH
}

export function longitudeDelta(from: number, to: number) {
  const delta = to - from
  if (Math.abs(delta) <= WORLD_WIDTH / 2) return delta
  return wrapLongitude(delta + WORLD_WIDTH / 2) - WORLD_WIDTH / 2
}

export function withinWorld(x: number, y: number) {
  return x >= 0 && x <= WORLD_WIDTH && y >= 0 && y <= WORLD_HEIGHT
}

export function zoneAt(x: number, y: number): ZoneId {
  const coast = SHORELINE - roughnessAt(x, y)
  if (islandHeight(x, y, bruma) > coast) return y < 247 + Math.sin(x / 87) * 20 ? 'forest' : 'valley'
  if (islandHeight(x, y, junco) > coast) return 'island'
  if (islandHeight(x, y, nacre) > coast) return 'nacre'
  return 'ocean'
}

export const crossing = { west: 517, east: 725, y: 332, eastY: 318 }

export function crossingY(x: number) {
  const progress = (x - crossing.west) / (crossing.east - crossing.west)
  return crossing.y + (crossing.eastY - crossing.y) * progress
}

export function onCrossing(x: number, y: number) {
  return x >= crossing.west && x <= crossing.east && Math.abs(y - crossingY(x)) < 15
}
