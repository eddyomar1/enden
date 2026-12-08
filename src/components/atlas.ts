import { compoundOf, moistureAt } from '../simulation/world.ts'
import type { World } from '../simulation/world.ts'
import { polarIceEdge, polarIceExtent } from '../simulation/polar.ts'
import { destinationAt } from '../simulation/geography.ts'
import { nutrientZoneColor, nutrientZoneRadius, nutrientZoneStrength } from '../simulation/nutrients.ts'
import { elements, initialPatchAt, patchRadiusKm, patchStrength, primordialPatches } from '../simulation/blob.ts'
import {
  crossing, crossingY, foundingRegion, longitudeDelta, PRIMORDIAL_RADIUS_KM, primordialTerrainHeight, SHORELINE, soupRegion, terrainHeight, WORLD_HEIGHT, WORLD_WIDTH, zoneAt,
} from '../simulation/terrain.ts'
import type { Point } from '../simulation/terrain.ts'

export type Layer = 'terrain' | 'moisture' | 'chemistry'
export type Camera = { center: Point; scale: number }
const centerOfMap = { x: foundingRegion.x, y: foundingRegion.y }
export const fitCamera: Camera = { center: centerOfMap, scale: 1 }
export const primordialCamera: Camera = { center: soupRegion, scale: 1.35 }
type RGB = [number, number, number]

const landPalette: [number, RGB][] = [
  [0.012, [152, 153, 107]], [0.040, [105, 139, 91]], [0.105, [59, 108, 75]],
  [0.26, [63, 109, 72]], [0.48, [80, 116, 75]], [0.67, [102, 128, 80]],
  [0.86, [136, 145, 102]], [1, [158, 158, 121]],
]
const seaPalette: [number, RGB][] = [
  [-0.61, [12, 30, 37]], [-0.40, [15, 40, 50]], [-0.24, [24, 55, 63]],
  [-0.115, [33, 72, 75]], [-0.049, [57, 105, 99]], [0.012, [93, 134, 102]],
]
const bathymetry = [-0.47, -0.35, -0.26, -0.195, -0.14, -0.10, -0.066, -0.040, -0.017]
const oceanMargin = { x: 200, y: 102 }
let cachedAtlas: HTMLCanvasElement | undefined
let primordialAtlas: HTMLCanvasElement | undefined

function texture(x: number, y: number) {
  let value = Math.imul(x + 1, 374761393) ^ Math.imul(y + 1, 668265263)
  value = Math.imul(value ^ (value >>> 13), 1274126177)
  return ((value ^ (value >>> 16)) >>> 0) / 4294967295
}

function paletteColor(elevation: number, palette: [number, RGB][], channel: number) {
  if (elevation <= palette[0][0]) return palette[0][1][channel]
  for (let end = 1; end < palette.length; end++) {
    const [upper, color] = palette[end]
    if (elevation > upper) continue
    const [lower, base] = palette[end - 1]
    const ratio = (elevation - lower) / (upper - lower)
    return base[channel] + (color[channel] - base[channel]) * ratio
  }
  return palette[palette.length - 1][1][channel]
}

function waterways(ctx: CanvasRenderingContext2D) {
  const rivers = [
    'M332 195 C325 213 303 222 307 244 S337 273 333 290 S304 312 305 333 S338 362 341 382 S324 411 311 431',
    'M412 238 C387 244 379 264 368 270 Q352 274 333 290',
    'M795 265 Q779 285 795 305 T801 346 Q792 365 778 379',
    'M750 76 Q746 93 765 100 T796 116',
  ]
  for (const river of rivers) {
    const path = new Path2D(river)
    ctx.strokeStyle = '#244d3ca0'
    ctx.lineWidth = 6
    ctx.stroke(path)
    ctx.strokeStyle = '#8eb7a094'
    ctx.lineWidth = 2.1
    ctx.stroke(path)
  }
}

function makeAtlas() {
  const layer = document.createElement('canvas')
  const width = layer.width = WORLD_WIDTH + oceanMargin.x * 2
  const height = layer.height = WORLD_HEIGHT + oceanMargin.y * 2
  const ctx = layer.getContext('2d')
  if (!ctx) return layer
  const image = ctx.createImageData(width, height)
  const field = new Float32Array(width * height)
  for (let row = 0; row < height; row++) {
    for (let column = 0; column < width; column++) {
      field[row * width + column] = terrainHeight(column - oceanMargin.x, row - oceanMargin.y)
    }
  }
  for (let row = 0; row < height; row++) {
    const y = row - oceanMargin.y
    for (let column = 0; column < width; column++) {
      const x = column - oceanMargin.x
      const index = row * width + column
      const h = field[index]
      const land = h > 0.012
      const grain = texture(x, y) - 0.5
      const ridges = Math.sin(x * 0.028 - y * 0.055) * Math.cos(y * 0.035 + x * 0.067)
        + Math.sin(x * 0.093 + y * 0.032) * Math.sin(y * 0.072 - x * 0.043) * 0.36
      const contour = land
        ? Math.abs(Math.sin((h + ridges * 0.026) * 82)) < 0.15
        : bathymetry.some((level) => Math.abs(h - level) < 0.0027)
      const derivative = field[Math.max(0, row - 1) * width + Math.max(0, column - 1)] - h
      const textureColor = grain * (land ? 14 : 4) + ridges * (land ? 11 : 2) + derivative * (land ? 720 : 160)
      const edge = Math.abs(h - 0.012) < 0.007 ? 19 : 0
      const grid = !land && (x % 45 === 0 || y % 45 === 0) ? 4 : 0
      const palette = land ? landPalette : seaPalette
      for (let channel = 0; channel < 3; channel++) {
        image.data[index * 4 + channel] = paletteColor(h, palette, channel) + textureColor
          + (contour ? (land ? -7 : 9) : 0) + edge + grid
      }
      image.data[index * 4 + 3] = 255
    }
  }
  ctx.putImageData(image, 0, 0)
  ctx.translate(oceanMargin.x, oceanMargin.y)

  for (let index = 0; index < 14700; index++) {
    const x = Math.floor(texture(index, 33) * WORLD_WIDTH)
    const y = Math.floor(texture(index, 71) * WORLD_HEIGHT)
    const h = field[(y + oceanMargin.y) * width + x + oceanMargin.x]
    if (h < 0.095 || h > 0.84) continue
    const density = Math.sin(x * 0.028 + y * 0.031) * Math.sin(y * 0.07 - x * 0.012)
    if (texture(index, 41) > 0.60 + density * 0.33) continue
    const radius = (0.45 + texture(index, 9) * 2.3) * (zoneAt(x, y) === 'forest' ? 1.25 : 0.81)
    ctx.fillStyle = '#142f2542'
    ctx.beginPath()
    ctx.ellipse(x + radius * 0.58, y + radius * 0.61, radius * 1.16, radius * 0.86, 0, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = index % 3 ? '#2149357d' : '#94ae6c51'
    ctx.beginPath()
    ctx.ellipse(x, y, radius, radius * 0.87, 0, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = '#b0c98742'
    ctx.fillRect(x - radius * 0.55, y - radius * 0.60, 0.8, 0.8)
  }
  waterways(ctx)
  return layer
}

export function getAtlas() {
  cachedAtlas ??= makeAtlas()
  return cachedAtlas
}

function zoneBoundaries(ctx: CanvasRenderingContext2D, world: World, layer: Layer) {
  if (layer !== 'moisture') return
  ctx.save()
  ctx.globalAlpha = 0.7
  for (let y = 9; y < WORLD_HEIGHT; y += 9) {
    for (let x = 9; x < WORLD_WIDTH; x += 9) {
      const zone = zoneAt(x + 4, y + 4)
      if (zone === 'ocean') continue
      const moisture = moistureAt(world, zone)
      ctx.fillStyle = moisture < 0.28 ? '#f9b26a57' : '#56d1d1' + (28 + Math.round(moisture * 100)).toString(16)
      ctx.fillRect(x, y, 9, 9)
    }
  }
  ctx.restore()
}

function drawCrossing(ctx: CanvasRenderingContext2D, world: World) {
  if (!world.crossingOpen) return
  ctx.save()
  ctx.beginPath()
  ctx.moveTo(crossing.west, crossingY(crossing.west))
  ctx.lineTo(crossing.east, crossingY(crossing.east))
  ctx.strokeStyle = '#152b28a8'
  ctx.lineWidth = 13
  ctx.stroke()
  ctx.setLineDash([4, 7])
  ctx.strokeStyle = '#d8cf99'
  ctx.lineWidth = 2
  ctx.stroke()
  ctx.restore()
}

function getPrimordialAtlas() {
  if (primordialAtlas) return primordialAtlas
  const canvas = document.createElement('canvas')
  canvas.width = WORLD_WIDTH
  canvas.height = WORLD_HEIGHT
  const ctx = canvas.getContext('2d')!
  const pixels = ctx.createImageData(WORLD_WIDTH, WORLD_HEIGHT)
  for (let y = 0; y < WORLD_HEIGHT; y++) {
    const latitude = y / WORLD_HEIGHT * Math.PI * 2
    for (let x = 0; x < WORLD_WIDTH; x++) {
      const longitude = x / WORLD_WIDTH * Math.PI * 2
      const bank = Math.sin(2 * longitude + latitude * 1.3) * 0.40
        + Math.sin(5 * longitude - latitude * 2.2) * 0.17 + Math.sin(latitude * 5 - 7 * longitude) * 0.11
      const ridges = Math.sin(23 * longitude + latitude * 17 + bank * 4.5) * 0.017
      const mottling = (texture(x, y) - 0.5) * 0.06
      const shelf = Math.pow(Math.max(0, 0.46 + bank + ridges + mottling), 1.25)
      const i = (y * WORLD_WIDTH + x) * 4
      const height = primordialTerrainHeight(x, y)
      const land = height > SHORELINE
      const coast = land && height < SHORELINE + 0.075
      const relief = height * 35 + mottling * 160
      pixels.data[i] = coast ? 154 : land ? 61 + relief : 12 + shelf * 36
      pixels.data[i + 1] = coast ? 139 : land ? 92 + relief : 28 + shelf * 77
      pixels.data[i + 2] = coast ? 95 : land ? 59 + relief : 43 + shelf * 75
      pixels.data[i + 3] = 255
    }
  }
  ctx.putImageData(pixels, 0, 0)
  primordialAtlas = canvas
  return canvas
}

function drawPolarIce(ctx: CanvasRenderingContext2D, day: number) {
  const extent = polarIceExtent(day)
  for (const south of [false, true]) {
    const pole = south ? WORLD_HEIGHT : 0
    const direction = south ? -1 : 1
    const gradient = ctx.createLinearGradient(0, pole, 0, pole + direction * (extent + 7))
    gradient.addColorStop(0, '#ecf8fc')
    gradient.addColorStop(0.72, '#cbe7ee')
    gradient.addColorStop(1, '#91c6d6')
    ctx.beginPath()
    ctx.moveTo(0, pole)
    for (let x = 0; x <= WORLD_WIDTH; x += 5) {
      ctx.lineTo(x, pole + direction * polarIceEdge(x, extent, south))
    }
    ctx.lineTo(WORLD_WIDTH, pole)
    ctx.closePath()
    ctx.fillStyle = gradient
    ctx.fill()
  }
}

function drawPrimordial(ctx: CanvasRenderingContext2D, world: World, layer: Layer) {
  ctx.drawImage(getPrimordialAtlas(), 0, 0)
  const day = world.day
  drawPolarIce(ctx, day)
  const areas = [
    ...primordialPatches.map((patch) => ({ ...initialPatchAt(patch, day, world.seed), strength: patchStrength(patch, day),
      radius: patchRadiusKm(patch, day), color: elements[patch.element].color })),
    ...world.nutrients.zones.map((zone) => ({ ...zone, strength: nutrientZoneStrength(zone, day),
      radius: nutrientZoneRadius(zone, day), color: nutrientZoneColor })),
  ]
  for (const patch of areas) {
    if (!patch.strength) continue
    const outline = Array.from({ length: 48 }, (_, index) =>
      destinationAt(patch, index / 48 * Math.PI * 2, patch.radius, PRIMORDIAL_RADIUS_KM))
    for (const offset of [-WORLD_WIDTH, 0, WORLD_WIDTH]) {
      ctx.beginPath()
      outline.forEach((point, vertex) => {
        const x = patch.x + offset + longitudeDelta(patch.x, point.x)
        if (vertex === 0) ctx.moveTo(x, point.y)
        else ctx.lineTo(x, point.y)
      })
      ctx.closePath()
      ctx.fillStyle = patch.color
      ctx.globalAlpha = patch.strength * (layer === 'chemistry' ? 0.34 : 0.14)
      ctx.fill()
      ctx.strokeStyle = patch.color
      ctx.lineWidth = 1.15
      ctx.globalAlpha = patch.strength * (layer === 'chemistry' ? 0.73 : 0.35)
      ctx.stroke()
    }
  }
  ctx.globalAlpha = 1
}

export function surfaceTexture(world: World, layer: Layer, canvas: HTMLCanvasElement) {
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  if (world.scenario === 'primordial') {
    drawPrimordial(ctx, world, layer)
    return
  }
  ctx.drawImage(getAtlas(), oceanMargin.x, oceanMargin.y, WORLD_WIDTH, WORLD_HEIGHT, 0, 0, WORLD_WIDTH, WORLD_HEIGHT)
  zoneBoundaries(ctx, world, layer)
  drawCrossing(ctx, world)
  if (layer !== 'chemistry') return
  for (const id of world.active) {
    const entity = world.entities[id]
    if (entity.kind !== 'flora' || entity.species !== 'heather') continue
    const concentration = compoundOf(entity)
    const radius = 9 + concentration * 23
    const glow = ctx.createRadialGradient(entity.x, entity.y, 0, entity.x, entity.y, radius)
    glow.addColorStop(0, 'rgba(249, 161, 88, ' + (0.17 + concentration * 0.55) + ')')
    glow.addColorStop(1, 'rgba(223, 137, 80, 0)')
    ctx.fillStyle = glow
    ctx.fillRect(entity.x - radius, entity.y - radius, radius * 2, radius * 2)
  }
}
