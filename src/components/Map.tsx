import { Crosshair, Layers, Minus, Plus, Scan, Sun, Waves, FlaskConical } from 'lucide-react'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { PointerEvent } from 'react'
import { clamp, KM_PER_UNIT, WORLD_AREA_KM2, WORLD_HEIGHT, WORLD_WIDTH } from '../simulation/terrain.ts'
import type { Habitat, Point } from '../simulation/terrain.ts'
import { habitatLabels, species, speciesIds } from '../simulation/species.ts'
import type { World } from '../simulation/world.ts'
import { fitCamera, getAtlas, paintMap, viewOf } from './atlas.ts'
import type { Camera, Layer } from './atlas.ts'

const layers = [
  { id: 'terrain', label: 'Terreno', icon: Layers },
  { id: 'moisture', label: 'Humedad', icon: Waves },
  { id: 'chemistry', label: 'Química', icon: FlaskConical },
] as const
const areaLabel = WORLD_AREA_KM2.toLocaleString('es-ES') + ' km²'
const scaleBarKm = 50

type Props = {
  world: World
  selected: number | null
  onSelect: (id: number) => void
  camera: Camera
  onCamera: (camera: Camera) => void
}

export function EcosystemMap({ world, selected, onSelect, camera, onCamera }: Props) {
  const [layer, setLayer] = useState<Layer>('terrain')
  const [habitat, setHabitat] = useState<Habitat | 'all'>('all')
  const [size, setSize] = useState({ width: 0, height: 0 })
  const map = useRef<HTMLCanvasElement>(null)
  const points = useRef(new Map<number, Point>())
  const press = useRef<{ x: number; y: number; center: Point; moved: boolean } | null>(null)

  useLayoutEffect(() => {
    const element = map.current
    if (!element) return
    const observer = new ResizeObserver(([entry]) => {
      setSize({ width: entry.contentRect.width, height: entry.contentRect.height })
    })
    observer.observe(element)
    return () => observer.disconnect()
  }, [])

  useEffect(() => {
    const element = map.current
    if (!element || !size.width || !size.height) return
    const artwork = getAtlas()
    const ratio = Math.min(window.devicePixelRatio || 1, 2)
    const bw = Math.round(size.width * ratio)
    const bh = Math.round(size.height * ratio)
    if (element.width !== bw) element.width = bw
    if (element.height !== bh) element.height = bh
    const ctx = element.getContext('2d')
    if (!ctx) return
    const starts = new Map<number, Point>()
    for (const id of world.active) {
      const entity = world.entities[id]
      if (entity.kind === 'fauna') starts.set(id, points.current.get(id) ?? entity)
    }
    const animate = !window.matchMedia('(prefers-reduced-motion: reduce)').matches
      && [...starts].some(([id, point]) => Math.hypot(point.x - world.entities[id].x, point.y - world.entities[id].y) > 1)
    const started = performance.now()
    let frame = 0
    function draw(now: number) {
      if (!ctx) return
      const progress = animate ? Math.min(1, (now - started) / 255) : 1
      const positions = new Map<number, Point>()
      for (const [id, begin] of starts) {
        const entity = world.entities[id]
        positions.set(id, {
          x: begin.x + (entity.x - begin.x) * progress,
          y: begin.y + (entity.y - begin.y) * progress,
        })
      }
      points.current = positions
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0)
      paintMap(ctx, artwork, world, size.width, size.height, camera, layer, selected, positions, habitat)
      if (progress < 1) frame = requestAnimationFrame(draw)
    }
    draw(started)
    return () => cancelAnimationFrame(frame)
  }, [world, selected, size, camera, layer, habitat])

  function zoom(factor: number) {
    const scale = clamp(camera.scale * factor, 1, 2.75)
    onCamera(scale === 1 ? fitCamera : { ...camera, scale })
  }

  function startDrag(event: PointerEvent<HTMLCanvasElement>) {
    if (event.button !== 0) return
    press.current = { x: event.clientX, y: event.clientY, center: camera.center, moved: false }
    event.currentTarget.setPointerCapture(event.pointerId)
  }

  function drag(event: PointerEvent<HTMLCanvasElement>) {
    const start = press.current
    if (!start) return
    const dx = event.clientX - start.x
    const dy = event.clientY - start.y
    if (Math.hypot(dx, dy) > 5) start.moved = true
    if (!start.moved || camera.scale <= 1) return
    const view = viewOf(size.width, size.height, camera)
    onCamera({ ...camera, center: {
      x: clamp(start.center.x - dx / view.scale, 0, WORLD_WIDTH),
      y: clamp(start.center.y - dy / view.scale, 0, WORLD_HEIGHT),
    } })
  }

  function selectEntity(event: PointerEvent<HTMLCanvasElement>) {
    const start = press.current
    press.current = null
    if (!start || start.moved) return
    const rect = event.currentTarget.getBoundingClientRect()
    const view = viewOf(size.width, size.height, camera)
    const x = (event.clientX - rect.left - view.x) / view.scale
    const y = (event.clientY - rect.top - view.y) / view.scale
    let best = 12 / view.scale
    let found: number | null = null
    for (const id of world.active) {
      const entity = world.entities[id]
      if (habitat !== 'all' && species[entity.species].habitat !== habitat) continue
      const point = points.current.get(id) ?? entity
      const distance = Math.hypot(point.x - x, point.y - y) / (entity.kind === 'fauna' ? 1.25 : 0.86)
      if (distance < best) {
        best = distance
        found = id
      }
    }
    if (found !== null) onSelect(found)
  }

  return (
    <section className="panel map-panel" aria-labelledby="map-title">
      <div className="map-toolbar">
        <div className="panel-title"><Crosshair size={17} /><h2 id="map-title">Mapa del ecosistema</h2></div>
        <div className="layer-switch" aria-label="Capas del mapa">
          {layers.map(({ id, label, icon: Icon }) => (
            <button key={id} type="button" aria-pressed={layer === id} onClick={() => setLayer(id)}>
              <Icon size={14} /><span>{label}</span>
            </button>
          ))}
        </div>
      </div>
      <div className="map-frame">
        <canvas
          ref={map}
          className={camera.scale > 1 ? 'atlas zoomed' : 'atlas'}
          aria-label="Mapa interactivo de las tres islas continentales y el mar de Enden con una superficie total de 500.000 kilómetros cuadrados."
          onPointerDown={startDrag}
          onPointerMove={drag}
          onPointerUp={selectEntity}
          onPointerCancel={() => { press.current = null }}
        />
        <div className="map-compass" aria-hidden="true"><span>N</span><i /></div>
        <div className="map-controls" aria-label="Controles de escala">
          <button type="button" className="icon-button" aria-label="Acercar mapa" title="Acercar mapa" disabled={camera.scale >= 2.75} onClick={() => zoom(1.35)}><Plus size={17} /></button>
          <button type="button" className="icon-button" aria-label="Alejar mapa" title="Alejar mapa" disabled={camera.scale <= 1} onClick={() => zoom(1 / 1.35)}><Minus size={17} /></button>
          <button type="button" className="icon-button" aria-label="Encuadrar archipiélago" title="Encuadrar archipiélago" onClick={() => onCamera(fitCamera)}><Scan size={16} /></button>
        </div>
        {layer === 'terrain' ? (
          <div className="map-scale" aria-hidden="true"><i style={{ width: scaleBarKm / KM_PER_UNIT * viewOf(size.width, size.height, camera).scale }} />{scaleBarKm} km</div>
        ) : (
          <div className="layer-note">{layer === 'moisture' ? <><Sun size={14} /> Ocre seco · turquesa húmedo</> : <><FlaskConical size={14} /> Resplandor según concentración</>}</div>
        )}
      </div>
      <div className="map-key">
        <div className="map-key-controls">
          <div className="segmented" aria-label="Hábitat visible en el mapa">
            {(['all', 'land', 'sea'] as const).map((id) => (
              <button key={id} type="button" aria-pressed={habitat === id} onClick={() => setHabitat(id)}>
                {id === 'all' ? 'Todo' : habitatLabels[id]}
              </button>
            ))}
          </div>
          <span className="map-area" title="Superficie total del planeta">{areaLabel}</span>
        </div>
        <div className="map-legend" aria-label="Leyenda de especies">
          {speciesIds.filter((id) => habitat === 'all' || species[id].habitat === habitat).map((id) => (
            <span key={id}><i className={'legend-dot ' + species[id].kind} style={{ background: species[id].color }} />{species[id].name}</span>
          ))}
        </div>
      </div>
    </section>
  )
}
