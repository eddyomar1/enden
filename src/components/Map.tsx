import { FlaskConical, Layers, Minus, Plus, RotateCw, Ruler, Scan, Waves } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import type { PointerEvent, KeyboardEvent } from 'react'
import { bearingTo, destinationAt, distanceKm } from '../simulation/geography.ts'
import { simulationTickMs } from '../simulation/timing.ts'
import { clamp, equatorialArchipelago, foundingRegion, longitudeDelta, PRIMORDIAL_AREA_KM2, PRIMORDIAL_RADIUS_KM, primordialIslands, WORLD_AREA_KM2, WORLD_HEIGHT, WORLD_WIDTH, wrapLongitude, zones } from '../simulation/terrain.ts'
import type { Habitat, Point } from '../simulation/terrain.ts'
import { habitatLabels, isBasal, scenarioSpecies, species } from '../simulation/species.ts'
import { phenotype } from '../simulation/evolution.ts'
import { individualSize, PLANET_RADIUS_KM } from '../simulation/scale.ts'
import type { World } from '../simulation/world.ts'
import { fitCamera, primordialCamera, surfaceTexture } from './atlas.ts'
import type { Camera, Layer } from './atlas.ts'
import { createGlobe, globeView, pickSurface, project } from './planet.ts'
import { elements, initialPatchAt, patchStrength, primordialPatches, soupNutrients } from '../simulation/blob.ts'
import { polarIceExtent } from '../simulation/polar.ts'
import { nutrientZoneColor, nutrientZoneRadius } from '../simulation/nutrients.ts'
import { bitColor, isBite } from '../simulation/bite.ts'

const layers = [
  { id: 'terrain', label: 'Terreno', icon: Layers },
  { id: 'moisture', label: 'Humedad', icon: Waves },
  { id: 'chemistry', label: 'Química', icon: FlaskConical },
] as const
const maxZoom = 18000
const clusterZoom = 3.5
const labels = [
  { ...foundingRegion, name: 'COSTA DE BRUMA' },
  { x: 343, y: 210, name: 'ISLA DE BRUMA' },
  { x: 811, y: 248, name: 'ISLA DEL JUNCO' },
  { x: 758, y: 76, name: 'ISLA DE NÁCAR' },
  { x: 672, y: 445, name: 'MAR DE ENDEN' },
]

const foundingBoundary = Array.from({ length: 73 }, (_, index) => (
  destinationAt(foundingRegion, index / 72 * 2 * Math.PI, foundingRegion.radiusKm)
))
const primordialLandmarks = [...primordialIslands, equatorialArchipelago]

type Props = {
  world: World
  selected: number | null
  onSelect: (id: number) => void
  camera: Camera
  autoRotate: boolean
  onAutoRotate: () => void
  onCamera: (camera: Camera) => void
}

type Marker = Point & { id?: number; position: Point; radius: number }
type Motion = { from: Point; to: Point; heading: number; kilometers: number }

export function EcosystemMap({ world, selected, onSelect, camera, autoRotate, onAutoRotate, onCamera }: Props) {
  const primordial = world.scenario === 'primordial'
  const radius = primordial ? PRIMORDIAL_RADIUS_KM : PLANET_RADIUS_KM
  const area = (primordial ? PRIMORDIAL_AREA_KM2 : WORLD_AREA_KM2).toLocaleString('es-ES')
  const initialView = primordial ? primordialCamera : fitCamera
  const [layer, setLayer] = useState<Layer>('terrain')
  const [habitat, setHabitat] = useState<Habitat | 'all'>('all')
  const [actualSize, setActualSize] = useState(false)
  const [error, setError] = useState('')
  const surface = useRef<HTMLCanvasElement>(null)
  const overlay = useRef<HTMLCanvasElement>(null)
  const container = useRef<HTMLDivElement>(null)
  const markers = useRef<Marker[]>([])
  const render = useRef<() => void>(() => {})
  const visible = useRef(new Map<number, Motion>())
  const positions = useRef(new Map<number, Point>())
  const time = useRef(0)
  const currentCamera = useRef(camera)
  const navigationCamera = useRef(camera)
  const state = useRef({ world, selected, camera, layer, habitat, actualSize, autoRotate })
  const pointers = useRef(new Map<number, Point>())
  const dragged = useRef(false)

  useEffect(() => {
    state.current = { world, selected, camera, layer, habitat, actualSize, autoRotate }
    render.current()
  }, [world, selected, camera, layer, habitat, actualSize, autoRotate])

  useEffect(() => {
    const scene = surface.current
    const hud = overlay.current
    const root = container.current
    if (!scene || !hud || !root) return
    const ctx = hud.getContext('2d')
    if (!ctx) return
    let globe: ReturnType<typeof createGlobe>
    let contextUnavailable = false
    try {
      globe = createGlobe(scene)
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : 'No se pudo iniciar el globo')
      return
    }
    function contextLost(event: Event) {
      event.preventDefault()
      contextUnavailable = true
      setError('Restaurando el globo…')
    }
    function contextRestored() {
      try {
        globe = createGlobe(scene!)
        contextUnavailable = false
        previousLayer = undefined
        setError('')
        schedule()
      } catch (problem) {
        setError(problem instanceof Error ? problem.message : 'No se pudo recuperar el globo')
      }
    }
    scene.addEventListener('webglcontextlost', contextLost)
    scene.addEventListener('webglcontextrestored', contextRestored)
    const texture = document.createElement('canvas')
    texture.width = WORLD_WIDTH
    texture.height = WORLD_HEIGHT
    const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches
    let width = 0
    let height = 0
    let ratio = 1
    let frame = 0
    let previousWorld: World | undefined
    let previousLayer: Layer | undefined
    let previousCrossing: boolean | undefined
    let previousGoal: Camera | undefined
    let orbitStop: Camera | undefined
    let previousOrbitFrame: number | undefined

    function draw(now: number) {
      frame = 0
      const data = state.current
      if (!ctx || contextUnavailable || width === 0 || height === 0) return
      const previousDay = previousWorld?.day ?? -1
      const primordialChanged = primordial && (polarIceExtent(previousDay) !== polarIceExtent(data.world.day)
        || (previousDay !== data.world.day && primordialPatches.some((patch) => patchStrength(patch, data.world.day) > 0))
        || primordialPatches.some((patch) =>
        patchStrength(patch, previousDay) !== patchStrength(patch, data.world.day))
        || (previousWorld !== data.world && ((previousWorld?.nutrients.zones.length ?? 0) + data.world.nutrients.zones.length > 0)))
      if (previousLayer !== data.layer || previousCrossing !== data.world.crossingOpen || primordialChanged
        || (!primordial && data.layer !== 'terrain' && previousWorld !== data.world)) {
        surfaceTexture(data.world, data.layer, texture)
        globe.texture(texture)
        previousLayer = data.layer
        previousCrossing = data.world.crossingOpen
      }
      if (previousWorld !== data.world) {
        if (previousWorld && (previousWorld.seed !== data.world.seed || previousWorld.day > data.world.day)) positions.current.clear()
        const moves = new Map<number, Motion>()
        for (const id of data.world.active) {
          const entity = data.world.entities[id]
          const from = positions.current.get(id) ?? entity
          moves.set(id, {
            from, to: entity,
            heading: bearingTo(from, entity), kilometers: distanceKm(from, entity, radius),
          })
        }
        visible.current = moves
        time.current = now
        previousWorld = data.world
      }
      if (data.camera !== previousGoal) {
        previousGoal = data.camera
        orbitStop = undefined
        previousOrbitFrame = undefined
        if (data.autoRotate) currentCamera.current = data.camera
      }
      const previous = currentCamera.current
      const rotating = data.autoRotate && pointers.current.size === 0
      if (rotating) {
        const seconds = Math.min(0.05, (now - (previousOrbitFrame ?? now)) / 1000)
        previousOrbitFrame = now
        orbitStop = { ...previous, center: { ...previous.center,
          x: wrapLongitude(previous.center.x + seconds * WORLD_WIDTH / 75 / previous.scale) } }
      } else {
        previousOrbitFrame = undefined
      }
      const goal = orbitStop ?? data.camera
      navigationCamera.current = goal
      const dx = longitudeDelta(previous.center.x, goal.center.x)
      const dy = goal.center.y - previous.center.y
      const dz = Math.log(goal.scale / previous.scale)
      const moving = !rotating && !reducedMotion && (Math.abs(dx) + Math.abs(dy) > 0.002 || Math.abs(dz) > 0.001)
      currentCamera.current = moving ? {
        center: { x: wrapLongitude(previous.center.x + dx * 0.26), y: previous.center.y + dy * 0.26 },
        scale: previous.scale * Math.exp(dz * 0.26),
      } : goal
      const view = globeView(currentCamera.current, width, height, radius)
      globe.paint(view)
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0)
      ctx.clearRect(0, 0, width, height)
      if (!primordial && currentCamera.current.scale < 8) {
        ctx.beginPath()
        let drawing = false
        for (const point of foundingBoundary) {
          const screen = project(view, point)
          if (!screen) { drawing = false; continue }
          if (drawing) ctx.lineTo(screen.x, screen.y)
          else ctx.moveTo(screen.x, screen.y)
          drawing = true
        }
        ctx.setLineDash([3, 5])
        ctx.strokeStyle = '#c8e5a78e'
        ctx.lineWidth = 1
        ctx.stroke()
        ctx.setLineDash([])
      }
      const nextMarkers: Marker[] = []
      const groups = new Map<string, { position: Point; count: number }>()
      const cellWidth = width < 600 ? 78 : 53
      const cellHeight = width < 600 ? 66 : 45
      const progress = reducedMotion ? 1 : Math.min(1, (now - time.current) / simulationTickMs)
      const nextPositions = new Map<number, Point>()
      for (const { id, reservedBy } of Object.values(data.world.corpses)) {
        if (currentCamera.current.scale < clusterZoom && id !== data.selected) continue
        const body = data.world.entities[id]
        const screen = project(view, body)
        if (!screen) continue
        const size = data.actualSize ? individualSize(data.world, body).lengthM * screen.pxPerMeter : 8
        if (size < 0.75 && id !== data.selected) continue
        const span = Math.max(2, Math.min(8, size / 2))
        ctx.strokeStyle = id === data.selected ? '#ffdfb5' : body.species === 'bite' || reservedBy !== undefined ? elements.biteCorpse.color : elements.corpse.color
        ctx.lineWidth = id === data.selected ? 2 : 1.5
        ctx.beginPath()
        ctx.moveTo(screen.x - span, screen.y - span)
        ctx.lineTo(screen.x + span, screen.y + span)
        ctx.moveTo(screen.x + span, screen.y - span)
        ctx.lineTo(screen.x - span, screen.y + span)
        ctx.stroke()
        nextMarkers.push({ ...screen, id, position: body, radius: Math.max(8, span) })
      }
      for (const [id, { from, to, heading, kilometers }] of visible.current) {
        const point = progress === 1 || kilometers === 0 ? to : destinationAt(from, heading, kilometers * progress, radius)
        nextPositions.set(id, point)
        const entity = data.world.entities[id]
        if (data.habitat !== 'all' && data.habitat !== species[entity.species].habitat) continue
        if (!project(view, point) && id !== data.selected) continue
        if (!data.actualSize && currentCamera.current.scale < clusterZoom && id !== data.selected) {
          const col = Math.floor(point.x / cellWidth)
          const row = Math.floor(point.y / cellHeight)
          const key = col + ':' + row
          const group = groups.get(key)
          if (group) {
            group.count++
            if (primordial) group.position = { x: wrapLongitude(group.position.x + longitudeDelta(group.position.x, point.x) / group.count), y: group.position.y + (point.y - group.position.y) / group.count }
          } else groups.set(key, { count: 1, position: primordial ? point : { x: wrapLongitude((col + 0.5) * cellWidth), y: clamp((row + 0.5) * cellHeight, 1, WORLD_HEIGHT - 1) } })
          continue
        }
        const screen = project(view, point)
        if (!screen) continue
        const length = individualSize(data.world, entity).lengthM
        const size = data.actualSize ? length * screen.pxPerMeter : clamp(5 + Math.log2(length * 5), 3, 10)
        if (size < 0.75 && id !== data.selected) continue
        const markerRadius = size / 2
        const traits = entity.kind === 'fauna' && isBasal(entity.species) ? phenotype(entity) : null
        const bite = isBite(entity) ? entity.bite : null
        const color = bite?.stage === 'larva' ? bitColor : traits?.color ?? species[entity.species].color
        ctx.fillStyle = color
        ctx.beginPath()
        if (entity.kind === 'flora') {
          ctx.moveTo(screen.x, screen.y - markerRadius)
          ctx.lineTo(screen.x + markerRadius, screen.y)
          ctx.lineTo(screen.x, screen.y + markerRadius)
          ctx.lineTo(screen.x - markerRadius, screen.y)
          ctx.closePath()
        } else if (bite?.stage === 'adult') {
          ctx.moveTo(screen.x - markerRadius * 1.35, screen.y - markerRadius)
          ctx.lineTo(screen.x, screen.y - markerRadius * 0.25)
          ctx.lineTo(screen.x + markerRadius * 1.35, screen.y - markerRadius)
          ctx.lineTo(screen.x, screen.y + markerRadius)
          ctx.closePath()
        } else {
          ctx.ellipse(screen.x, screen.y, markerRadius, markerRadius * (traits?.bodyRatio ?? 0.58), 0, 0, Math.PI * 2)
        }
        ctx.fill()
        if (id === data.selected) {
          ctx.strokeStyle = '#e4f8b9'
          ctx.lineWidth = 1
          ctx.beginPath()
          ctx.arc(screen.x, screen.y, Math.max(9, markerRadius + 4), 0, Math.PI * 2)
          ctx.stroke()
        }
        nextMarkers.push({ ...screen, id, position: point, radius: Math.max(11, markerRadius) })
      }
      positions.current = nextPositions

      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.font = '600 10px system-ui'
      for (const group of groups.values()) {
        const screen = project(view, group.position)
        if (!screen) continue
        const radius = clamp(6 + Math.sqrt(group.count) * 0.75, 7, 15)
        ctx.fillStyle = '#122e2deb'
        ctx.strokeStyle = '#94bba5a0'
        ctx.beginPath()
        ctx.arc(screen.x, screen.y, radius, 0, Math.PI * 2)
        ctx.fill()
        ctx.stroke()
        ctx.fillStyle = '#dcf6cc'
        ctx.fillText(String(group.count), screen.x, screen.y + 0.5)
        nextMarkers.push({ ...screen, position: group.position, radius })
      }
      if (currentCamera.current.scale < (primordial ? 10 : 5)) {
        const visibleLabels = primordial ? primordialPatches.flatMap((patch) => patch.label
          ? [{ ...initialPatchAt(patch, data.world.day, data.world.seed), name: patch.label.toUpperCase() }] : []).filter((patch) =>
          patchStrength(patch, data.world.day) > 0
          && (patch.element !== 'biofilm' || currentCamera.current.scale >= 3)) : labels
        const zoneLabels = primordial && currentCamera.current.scale >= 3
          ? data.world.nutrients.zones.filter((zone) => nutrientZoneRadius(zone, data.world.day) >= 1)
            .map((zone) => ({ ...zone, name: 'NUTRIENTES ' + zone.id })) : []
        for (const label of [...visibleLabels, ...zoneLabels, ...(primordial ? primordialLandmarks : [])]) {
          const screen = project(view, label)
          if (!screen) continue
          const y = screen.y - (primordial ? 24 : 0)
          ctx.lineWidth = 4
          ctx.strokeStyle = '#14262c'
          ctx.strokeText(label.name, screen.x, y)
          ctx.fillStyle = '#e4e9d5'
          ctx.fillText(label.name, screen.x, y)
        }
      }
      markers.current = nextMarkers
      if (rotating || moving || progress < 1) schedule()
    }
    function schedule() {
      if (!frame) frame = requestAnimationFrame(draw)
    }
    const resize = new ResizeObserver(([entry]) => {
      width = entry.contentRect.width
      height = entry.contentRect.height
      ratio = Math.min(devicePixelRatio || 1, 1.5)
      scene.width = hud.width = Math.round(width * ratio)
      scene.height = hud.height = Math.round(height * ratio)
      schedule()
    })
    resize.observe(root)
    render.current = schedule
    schedule()
    return () => {
      render.current = () => {}
      cancelAnimationFrame(frame)
      resize.disconnect()
      scene.removeEventListener('webglcontextlost', contextLost)
      scene.removeEventListener('webglcontextrestored', contextRestored)
      globe.dispose()
    }
  }, [primordial, radius])

  useEffect(() => {
    const element = overlay.current
    if (!element) return
    function wheel(event: WheelEvent) {
      event.preventDefault()
      const old = navigationCamera.current
      const factor = Math.exp(clamp(-event.deltaY * (event.deltaMode === 1 ? 0.045 : 0.002), -0.45, 0.45))
      const rect = element!.getBoundingClientRect()
      const point = factor > 1 ? pickSurface(
        globeView(currentCamera.current, rect.width, rect.height), event.clientX - rect.left, event.clientY - rect.top,
      ) : undefined
      const center = point ? {
        x: wrapLongitude(old.center.x + longitudeDelta(old.center.x, point.x) * 0.45),
        y: clamp(old.center.y + (point.y - old.center.y) * 0.45, 0.15, WORLD_HEIGHT - 0.15),
      } : old.center
      onCamera({ center, scale: clamp(old.scale * factor, 1, maxZoom) })
    }
    element.addEventListener('wheel', wheel, { passive: false })
    return () => element.removeEventListener('wheel', wheel)
  }, [onCamera])

  function zoom(factor: number) {
    const view = navigationCamera.current
    onCamera({ ...view, scale: clamp(view.scale * factor, 1, maxZoom) })
  }

  function drag(dx: number, dy: number) {
    const view = navigationCamera.current
    const latitude = 1 - 2 * view.center.y / WORLD_HEIGHT
    const horizontal = Math.max(0.15, Math.sqrt(1 - latitude * latitude))
    const speed = 0.9 / view.scale
    onCamera({
      ...view,
      center: {
        x: wrapLongitude(view.center.x - dx * speed / horizontal),
        y: clamp(view.center.y - dy * speed * horizontal, 0.15, WORLD_HEIGHT - 0.15),
      },
    })
  }

  function start(event: PointerEvent<HTMLCanvasElement>) {
    if (event.button !== 0) return
    if (!pointers.current.size) {
      dragged.current = false
      if (autoRotate) onCamera(currentCamera.current)
    }
    pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY })
    if (pointers.current.size > 1) dragged.current = true
    event.currentTarget.setPointerCapture(event.pointerId)
  }

  function move(event: PointerEvent<HTMLCanvasElement>) {
    const last = pointers.current.get(event.pointerId)
    if (!last) return
    const dx = event.clientX - last.x
    const dy = event.clientY - last.y
    if (!dragged.current && Math.hypot(dx, dy) < 4) return
    dragged.current = true
    pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY })
    const other = [...pointers.current].find(([id]) => id !== event.pointerId)?.[1]
    if (other) {
      const previous = Math.hypot(last.x - other.x, last.y - other.y)
      if (previous > 0) zoom(Math.hypot(event.clientX - other.x, event.clientY - other.y) / previous)
    } else drag(dx, dy)
  }

  function select(event: PointerEvent<HTMLCanvasElement>) {
    if (!pointers.current.delete(event.pointerId) || dragged.current) return
    const rect = event.currentTarget.getBoundingClientRect()
    const x = event.clientX - rect.left
    const y = event.clientY - rect.top
    let best: Marker | undefined
    let distance = Infinity
    for (const marker of markers.current) {
      const separation = Math.hypot(marker.x - x, marker.y - y)
      if (separation > marker.radius || separation >= distance) continue
      best = marker
      distance = separation
    }
    if (best?.id !== undefined) onSelect(best.id)
    else if (best) onCamera({ center: best.position, scale: 6 })
  }

  function keyboard(event: KeyboardEvent<HTMLCanvasElement>) {
    const directions: Record<string, Point> = {
      ArrowLeft: { x: 32, y: 0 }, ArrowRight: { x: -32, y: 0 },
      ArrowUp: { x: 0, y: 32 }, ArrowDown: { x: 0, y: -32 },
    }
    const direction = directions[event.key]
    if (direction) drag(direction.x, direction.y)
    else if (event.key === '+') zoom(1.7)
    else if (event.key === '-') zoom(1 / 1.7)
    else return
    event.preventDefault()
  }

  const altitude = 2.05 * radius / camera.scale
  const reserves = Math.round(soupNutrients(world.day) * 100)
  return (
    <section className={'planet-view' + (primordial ? ' primordial' : '')} aria-label="Planeta de Enden">
      <div ref={container} className="planet-canvas">
        <canvas ref={surface} aria-hidden="true" />
        <canvas ref={overlay} tabIndex={0} aria-label="Globo interactivo. Arrastra o usa las flechas para girar. Usa más y menos para acercar o alejar."
          onPointerDown={start} onPointerMove={move} onPointerUp={select} onKeyDown={keyboard}
          onPointerCancel={(event) => pointers.current.delete(event.pointerId)} />
      </div>
      {error && <div className="planet-error" role="alert">{error}</div>}
      <div className="planet-heading">
        <h1>{primordial ? 'Enden 1.5' : 'Planeta Enden'}</h1><span>{area} km² · Radio {radius.toFixed(1).replace('.', ',')} km</span>
        {primordial && (
          <button className="soup-status" type="button" onClick={() => onCamera({ center: initialPatchAt(primordialPatches[0], world.day, world.seed), scale: 8 })}>
            <i aria-hidden="true" /> Sopa · {reserves ? `${reserves} % de nutrientes` : 'Sin nutrientes'}
          </button>
        )}
      </div>
      <div className="planet-tools">
        <div className="layer-switch" aria-label="Capas del globo">{layers.filter(({ id }) => !primordial || id !== 'moisture').map(({ id, label, icon: Icon }) => (
          <button key={id} type="button" aria-pressed={layer === id} onClick={() => setLayer(id)}><Icon size={14} />{primordial && id === 'chemistry' ? 'Elementos' : label}</button>
        ))}</div>
        {!primordial && <div className="segmented" aria-label="Hábitat visible">
          {(['all', 'land', 'sea'] as const).map((id) => <button key={id} aria-pressed={habitat === id} onClick={() => setHabitat(id)}>{id === 'all' ? 'Todo' : habitatLabels[id]}</button>)}
        </div>}
      </div>
      <label className="planet-jump">
        <span className="sr-only">Centrar en una región</span>
        <select value="" onChange={(event) => {
          if (primordial) {
            if (event.target.value === equatorialArchipelago.name) {
              onCamera({ center: equatorialArchipelago, scale: 1.75 })
              return
            }
            const basePatch = primordialPatches.find((item) => item.label === event.target.value)
            const patch = (basePatch ? initialPatchAt(basePatch, world.day, world.seed) : undefined)
              ?? primordialIslands.find((island) => island.name === event.target.value)
              ?? world.nutrients.zones.find((zone) => `nutrientes-${zone.id}` === event.target.value)
            if (patch) onCamera({ center: patch, scale: 8 })
            return
          }
          if (event.target.value === 'origin') {
            onCamera({ center: foundingRegion, scale: 7 })
            return
          }
          const zone = zones[event.target.value as 'valley' | 'island' | 'nacre']
          if (zone) onCamera({ center: { x: zone.x, y: zone.y }, scale: 5 })
        }}>
          <option value="" disabled>Ir a una región</option>
          {primordial && primordialLandmarks.map(({ name }) => <option key={name} value={name}>{name}</option>)}
          {primordial && world.nutrients.zones.map((zone) => <option key={zone.id} value={`nutrientes-${zone.id}`}>Zona de nutrientes {zone.id}</option>)}
          {primordial ? primordialPatches.filter((patch) => patch.label && patchStrength(patch, world.day) > 0)
            .map((patch) => <option key={patch.label} value={patch.label}>{patch.label}</option>) : <>
            <option value="origin">Costa de Bruma · Origen</option><option value="valley">Isla de Bruma</option>
            <option value="island">Isla del Junco</option><option value="nacre">Isla de Nácar</option>
          </>}
        </select>
      </label>
      <div className="planet-navigation" aria-label="Controles de navegación">
        <button className="icon-button" type="button" aria-label="Rotación automática" aria-pressed={autoRotate}
          title={autoRotate ? 'Pausar rotación automática' : 'Activar rotación automática'} onClick={onAutoRotate}><RotateCw size={17} /></button>
        <button className="icon-button" aria-label="Acercar globo" title="Acercar globo" onClick={() => zoom(1.7)} disabled={camera.scale >= maxZoom}><Plus size={18} /></button>
        <button className="icon-button" aria-label="Alejar globo" title="Alejar globo" onClick={() => zoom(1 / 1.7)} disabled={camera.scale <= 1}><Minus size={18} /></button>
        <button className="icon-button" aria-label="Volver a la órbita inicial" title="Volver a la órbita inicial" onClick={() => onCamera(initialView)}><Scan size={18} /></button>
      </div>
      <details className="globe-legend">
        <summary>Leyenda</summary>
        <div className="globe-legend-content">
          {layer === 'moisture' && <p>Ocre seco · turquesa húmedo</p>}
          {layer === 'chemistry' && !primordial && <p>Brillo ámbar según la concentración del compuesto.</p>}
          <ul>
            {scenarioSpecies[world.scenario].filter((id) => habitat === 'all' || species[id].habitat === habitat).map((id) => (
              id === 'bite' ? [
                <li key="bit"><i className="legend-dot" style={{ backgroundColor: bitColor }} />Bit · larva acuática</li>,
                <li key="bite"><i className="legend-dot" style={{ backgroundColor: species.bite.color }} />Bite · adulto volador</li>,
              ] : <li key={id}><i className={`legend-dot ${species[id].kind}`} style={{ backgroundColor: species[id].color }} />{species[id].name}</li>
            ))}
            {primordial && <li><i className="legend-dot" style={{ backgroundColor: '#cbe7ee' }} />Hielo polar estacional</li>}
            {primordial && <li><i className="legend-dot" style={{ backgroundColor: nutrientZoneColor }} />Nutrientes de descomposición</li>}
            {primordial && (Object.keys(elements) as (keyof typeof elements)[]).map((id) => (
              <li key={id}><i className="legend-dot" style={{ backgroundColor: elements[id].color }} />{elements[id].name}</li>
            ))}
          </ul>
        </div>
      </details>
      <div className="planet-scale">
        <button className="button secondary" aria-pressed={actualSize} onClick={() => setActualSize((value) => !value)}><Ruler size={15} />{actualSize ? 'Tamaño real' : 'Marcadores ampliados'}</button>
        <span>Altitud {altitude < 1 ? Math.round(altitude * 1000) + ' m' : altitude.toFixed(1).replace('.', ',') + ' km'}</span>
      </div>
    </section>
  )
}
