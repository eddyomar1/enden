import { species } from '../simulation/species.ts'
import { ageOf, compoundOf, gene, moistureAt } from '../simulation/world.ts'
import type { Entity, World } from '../simulation/world.ts'
import {
  crossing, crossingY, terrainHeight, WORLD_HEIGHT, WORLD_WIDTH, zoneAt, zoneIds, zones,
} from '../simulation/terrain.ts'
import type { Habitat, Point } from '../simulation/terrain.ts'

export type Layer = 'terrain' | 'moisture' | 'chemistry'
export type Camera = { center: Point; scale: number }
export const centerOfMap = { x: WORLD_WIDTH / 2, y: WORLD_HEIGHT / 2 }
export const fitCamera = { center: centerOfMap, scale: 1 }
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

export function viewOf(width: number, height: number, camera: Camera) {
  const scale = Math.min(width / WORLD_WIDTH, height / WORLD_HEIGHT) * camera.scale
  return {
    scale,
    x: width / 2 - camera.center.x * scale,
    y: height / 2 - camera.center.y * scale,
  }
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

function drawEntity(ctx: CanvasRenderingContext2D, world: World, entity: Entity, point: Point, layer: Layer) {
  const { x, y } = point
  const definition = species[entity.species]
  const { color, habitat } = definition
  if (entity.kind === 'flora') {
    if (layer === 'chemistry' && entity.species === 'heather') {
      const amount = compoundOf(entity)
      const radius = 9 + amount * 23
      const glow = ctx.createRadialGradient(x, y, 0, x, y, radius)
      glow.addColorStop(0, 'rgba(249, 161, 88, ' + (0.17 + amount * 0.55) + ')')
      glow.addColorStop(1, 'rgba(223, 137, 80, 0)')
      ctx.fillStyle = glow
      ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2)
    }
    const size = 1.2 + entity.biomass * 1.55
    ctx.beginPath()
    ctx.fillStyle = color + (habitat === 'sea' ? 'be' : '9a')
    if (entity.species !== 'fern') {
      ctx.moveTo(x, y - size)
      ctx.lineTo(x + size, y)
      ctx.lineTo(x, y + size)
      ctx.lineTo(x - size, y)
      ctx.closePath()
    } else ctx.arc(x, y, size, 0, Math.PI * 2)
    ctx.fill()
    return
  }

  const young = ageOf(world, entity) < definition.maturity
  const predator = species[entity.species].diet.mode === 'carnivore'
  const radius = (predator ? 5 : entity.species === 'deer' ? 4.4 : 3.6) * (young ? 0.78 : 1) * (0.85 + gene(entity, 0) * 0.23)
  ctx.save()
  ctx.translate(x, y)
  ctx.rotate(entity.heading)
  ctx.fillStyle = '#152a22ba'
  ctx.beginPath()
  ctx.ellipse(0.65, 0.65, radius + 1.9, radius * 0.71 + 1.5, 0, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = color
  ctx.beginPath()
  ctx.ellipse(0, 0, radius, radius * 0.67, 0, 0, Math.PI * 2)
  if (habitat === 'sea' && entity.species !== 'turtle') {
    ctx.moveTo(-radius * 0.65, 0)
    ctx.lineTo(-radius * 1.45, -radius * 0.75)
    ctx.lineTo(-radius * 1.45, radius * 0.75)
    ctx.closePath()
  } else {
    ctx.ellipse(radius * 0.88, 0, radius * 0.46, radius * 0.41, 0, 0, Math.PI * 2)
  }
  ctx.fill()
  if (predator) {
    ctx.strokeStyle = color
    ctx.lineWidth = 0.8
    ctx.beginPath()
    ctx.arc(0, 0, radius + 1.9, -1.05, 1.05)
    ctx.stroke()
  }
  ctx.restore()
}

function labelBiomes(ctx: CanvasRenderingContext2D, zoom: number, scale: number) {
  ctx.save()
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.font = '600 ' + Math.max(10 / Math.sqrt(zoom), 8 / scale) + 'px "DM Sans Variable", sans-serif'
  const labelLocations = {
    forest: { x: 343, y: 119 },
    valley: { x: 383, y: 383 },
    island: { x: 811, y: 250 },
    nacre: { x: 758, y: 76 },
    ocean: { x: 709, y: 463 },
  }
  for (const zone of zoneIds) {
    const { x, y } = labelLocations[zone]
    const name = zones[zone].name.toLocaleUpperCase('es')
    const width = ctx.measureText(name).width
    const height = Math.max(23 / Math.sqrt(zoom), 13 / scale)
    ctx.fillStyle = '#152b24c0'
    ctx.beginPath()
    ctx.roundRect(x - width / 2 - 9, y - height / 2, width + 18, height, 3)
    ctx.fill()
    ctx.fillStyle = '#e2e7c5'
    ctx.fillText(name, x, y)
  }
  ctx.fillStyle = '#e2e7c5'
  ctx.fillText('ISLA DE BRUMA', 219, 220)
  ctx.restore()
}

export function paintMap(
  ctx: CanvasRenderingContext2D, atlas: HTMLCanvasElement, world: World,
  width: number, height: number, camera: Camera, layer: Layer,
  entityId: number | null, positions: Map<number, Point>, habitat: Habitat | 'all',
) {
  const view = viewOf(width, height, camera)
  ctx.fillStyle = '#0c1e25'
  ctx.fillRect(0, 0, width, height)
  ctx.save()
  ctx.translate(view.x, view.y)
  ctx.scale(view.scale, view.scale)
  ctx.drawImage(atlas, -oceanMargin.x, -oceanMargin.y)
  ctx.strokeStyle = '#9ac0bd32'
  ctx.lineWidth = 1
  ctx.strokeRect(0, 0, WORLD_WIDTH, WORLD_HEIGHT)

  zoneBoundaries(ctx, world, layer)
  drawCrossing(ctx, world)
  for (const id of world.active) {
    const entity = world.entities[id]
    if (entity.kind === 'flora' && (id === entityId || habitat === 'all' || species[entity.species].habitat === habitat)) {
      drawEntity(ctx, world, entity, entity, layer)
    }
  }
  for (const id of world.active) {
    const entity = world.entities[id]
    if (entity.kind === 'fauna' && (id === entityId || habitat === 'all' || species[entity.species].habitat === habitat)) {
      drawEntity(ctx, world, entity, positions.get(id) ?? entity, layer)
    }
  }
  labelBiomes(ctx, camera.scale, view.scale)
  ctx.restore()

  const selected = entityId === null ? undefined : world.entities[entityId]
  if (!selected || selected.died !== null) return
  const point = positions.get(selected.id) ?? selected
  const x = view.x + point.x * view.scale
  const y = view.y + point.y * view.scale
  ctx.strokeStyle = '#e2f8a1'
  ctx.fillStyle = '#d9f28b24'
  ctx.lineWidth = 1.3
  ctx.beginPath()
  ctx.arc(x, y, 11, 0, Math.PI * 2)
  ctx.fill()
  ctx.stroke()
  ctx.beginPath()
  ctx.moveTo(x + 9, y - 7)
  ctx.lineTo(x + 18, y - 16)
  ctx.lineTo(x + 27, y - 16)
  ctx.stroke()
  const text = species[selected.species].name
  ctx.font = '600 10px "DM Sans Variable", sans-serif'
  const labelWidth = ctx.measureText(text).width + 16
  ctx.fillStyle = '#18271feF'
  ctx.beginPath()
  ctx.roundRect(x + 25, y - 27, labelWidth, 21, 4)
  ctx.fill()
  ctx.strokeStyle = '#4b6643'
  ctx.lineWidth = 1
  ctx.stroke()
  ctx.fillStyle = '#e8f2cb'
  ctx.textBaseline = 'middle'
  ctx.fillText(text, x + 33, y - 16)
}
