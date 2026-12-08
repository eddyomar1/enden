import { RotateCcw } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import type { KeyboardEvent, PointerEvent } from 'react'
import { boneLength, buildAnatomy, hasAnatomy } from '../simulation/anatomy.ts'
import type { Anatomy, AnatomicalAnimal } from '../simulation/anatomy.ts'
import { individualSize } from '../simulation/scale.ts'
import { bodyChangeLabels } from '../simulation/blobBody.ts'
import { blobTraits } from '../simulation/blob.ts'
import { species } from '../simulation/species.ts'
import { clamp } from '../simulation/terrain.ts'
import { displayName, entityLabel, isBlob } from '../simulation/world.ts'
import type { World } from '../simulation/world.ts'
import { defaultAnatomyCamera, hitBone, renderAnatomy } from './anatomyScene.ts'
import type { AnatomyCamera, AnatomyLayer } from './anatomyScene.ts'

const layers: Record<AnatomyLayer, string> = { body: 'Cuerpo', xray: 'Rayos X', bones: 'Esqueleto' }
const regions = { head: 'Cabeza y cuello', torso: 'Torso', limbs: 'Extremidades', tail: 'Cola' } as const
const decimal = new Intl.NumberFormat('es-ES', { maximumFractionDigits: 2 })
const cm = (value: number) => decimal.format(value) + ' cm'

function AnatomyViewport({ model, title, camera, layer, selected, reference, onCamera, onSelect }: {
  model: Anatomy; title: string; camera: AnatomyCamera; layer: AnatomyLayer; selected: string; reference: number
  onCamera: (update: (camera: AnatomyCamera) => AnatomyCamera) => void
  onSelect: (id: string) => void
}) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const projection = useRef<ReturnType<typeof renderAnatomy>>([])
  const drag = useRef<{ pointer: number; x: number; y: number; moved: boolean } | null>(null)
  const [size, setSize] = useState({ width: 0, height: 0 })

  useEffect(() => {
    if (!canvas.current) return
    const element = canvas.current
    const observer = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect
      setSize({ width, height })
    })
    observer.observe(element)
    return () => observer.disconnect()
  }, [])

  useEffect(() => {
    const element = canvas.current
    const ctx = element?.getContext('2d')
    if (!element || !ctx || size.width < 1 || size.height < 1) return
    const ratio = Math.min(2, window.devicePixelRatio || 1)
    element.width = Math.round(size.width * ratio)
    element.height = Math.round(size.height * ratio)
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0)
    projection.current = renderAnatomy(ctx, model, { ...size, camera, layer, selected, reference, ruler: true })
  }, [size, camera, layer, selected, reference, model])

  function orbit(dx: number, dy: number) {
    onCamera((previous) => ({ ...previous, yaw: previous.yaw + dx, tilt: clamp(previous.tilt + dy, -1.56, 1.58) }))
  }

  function start(event: PointerEvent<HTMLCanvasElement>) {
    if (event.button !== 0 || drag.current) return
    drag.current = { pointer: event.pointerId, x: event.clientX, y: event.clientY, moved: false }
    event.currentTarget.setPointerCapture(event.pointerId)
  }

  function move(event: PointerEvent<HTMLCanvasElement>) {
    const previous = drag.current
    if (!previous || previous.pointer !== event.pointerId) return
    const dx = event.clientX - previous.x
    const dy = event.clientY - previous.y
    if (!previous.moved && Math.hypot(dx, dy) < 4) return
    drag.current = { pointer: event.pointerId, x: event.clientX, y: event.clientY, moved: true }
    orbit(dx * 0.013, dy * 0.011)
  }

  function end(event: PointerEvent<HTMLCanvasElement>) {
    const previous = drag.current
    if (!previous || previous.pointer !== event.pointerId) return
    drag.current = null
    if (previous.moved) return
    const bounds = event.currentTarget.getBoundingClientRect()
    const bone = hitBone(projection.current, event.clientX - bounds.left, event.clientY - bounds.top)
    if (bone) onSelect(bone.id)
  }

  function keyboard(event: KeyboardEvent<HTMLCanvasElement>) {
    const directions: Record<string, [number, number]> = { ArrowLeft: [-0.13, 0], ArrowRight: [0.13, 0], ArrowUp: [0, -0.13], ArrowDown: [0, 0.13] }
    const direction = directions[event.key]
    if (!direction) return
    event.preventDefault()
    orbit(...direction)
  }

  return (
    <figure className="anatomy-figure">
      <figcaption>{title} <span>{cm(model.length)} de hocico a cola</span></figcaption>
      <canvas ref={canvas} tabIndex={0} role="img" aria-label={'Modelo anatómico de ' + title}
        onPointerDown={start} onPointerMove={move} onPointerUp={end} onPointerCancel={() => { drag.current = null }}
        onLostPointerCapture={() => { drag.current = null }} onKeyDown={keyboard} />
    </figure>
  )
}

export function AnatomyViewer({ world, animal }: { world: World; animal: AnatomicalAnimal }) {
  const blob = animal.species === 'blob'
  const [layer, setLayer] = useState<AnatomyLayer>('xray')
  const [camera, setCamera] = useState(defaultAnatomyCamera)
  const [selected, setSelected] = useState(blob ? 'hinge' : 'sternum')
  const [comparison, setComparison] = useState('')
  const [pose, setPose] = useState(0)
  const primary = buildAnatomy(animal, individualSize(world, animal).lengthM * 100, pose)

  const relatives = useMemo(() => {
    const parents = (animal.parents ?? []).map((id, index) => ({ entity: world.entities[id], label: animal.parents?.length === 1 ? 'Progenitor' : index === 0 ? 'Madre' : 'Padre' }))
    const children = Object.values(world.entities).filter((entity) => entity.parents?.includes(animal.id))
      .map((entity) => ({ entity, label: 'Cría' }))
    return [...parents, ...children].flatMap(({ entity, label }) => entity && hasAnatomy(entity) ? [{ animal: entity, label }] : [])
  }, [animal.id, animal.parents, world.entities])
  const relative = relatives.find((entry) => entry.animal.id === Number(comparison))
  const other = relative && buildAnatomy(relative.animal, individualSize(world, relative.animal).lengthM * 100, pose)
  const reference = Math.max(primary.footprint ?? primary.length, primary.torsoWidth, other?.footprint ?? other?.length ?? 0, other?.torsoWidth ?? 0)
  const parts = (model: Anatomy) => [...model.bones, ...(model.connectors ?? []), ...(model.muscles ?? [])]
  const primaryParts = parts(primary)
  const otherParts = other ? parts(other) : []
  const catalog = new Map([...primaryParts, ...otherParts].map((bone) => [bone.id, bone]))
  const current = catalog.get(selected) ?? primaryParts[0]
  const primaryBone = primaryParts.find((bone) => bone.id === current.id)
  const comparedBone = otherParts.find((bone) => bone.id === current.id)
  const tissueCount = (model: Anatomy | undefined, tissue: 'joint' | 'ligament') =>
    model?.connectors?.filter((bone) => bone.tissue === tissue).length
  const measurements = blob
    ? [['Huesos', primary.bones.length, other?.bones.length],
      ['Articulaciones', tissueCount(primary, 'joint'), tissueCount(other, 'joint')],
      ['Ligamentos', tissueCount(primary, 'ligament'), tissueCount(other, 'ligament')],
      ['Músculos', primary.muscles?.length, other?.muscles?.length]]
    : [['Vértebras del torso', primary.vertebrae, other?.vertebrae], ['Pares de costillas', primary.ribs, other?.ribs], ['Pares de extremidades', primary.limbPairs, other?.limbPairs]]
  const swim = isBlob(animal) ? blobTraits(animal) : null
  const comparisonSwim = relative && isBlob(relative.animal) ? blobTraits(relative.animal) : null

  function selectBone(id: string) {
    setSelected(id)
    if (layer === 'body' || catalog.get(id)?.tissue === 'muscle') setLayer('xray')
  }

  return (
    <section className="anatomy-viewer" aria-label="Visor anatómico">
      <div className="anatomy-controls">
        <div className="segmented" aria-label="Capa anatómica">
          {(Object.keys(layers) as AnatomyLayer[]).map((id) => (
            <button key={id} type="button" aria-pressed={layer === id} onClick={() => setLayer(id)}>{layers[id]}</button>
          ))}
        </div>
        <div className="anatomy-perspectives" aria-label="Orientación del modelo">
          <button className="quiet-button" type="button" onClick={() => setCamera((view) => ({ ...view, yaw: 0, tilt: Math.PI / 2 }))}>Dorsal</button>
          <button className="quiet-button" type="button" onClick={() => setCamera((view) => ({ ...view, yaw: 0, tilt: 0 }))}>Lateral</button>
          <button className="icon-button" type="button" aria-label="Restaurar vista anatómica" onClick={() => setCamera(defaultAnatomyCamera)}><RotateCcw size={15} /></button>
        </div>
      </div>
      <div className="anatomy-fields">
        <label className="field"><span>Comparar con un familiar</span>
          <select value={comparison} onChange={(event) => setComparison(event.target.value)} disabled={!relatives.length}>
            <option value="">{relatives.length ? 'Elige un familiar' : 'Aún no tiene familiares registrados'}</option>
            {relatives.map((entry) => <option key={entry.animal.id} value={entry.animal.id}>
              {entry.label} · {entityLabel(entry.animal)} · Gen. {entry.animal.generation}
            </option>)}
          </select>
        </label>
        <label className="field anatomy-zoom"><span>Aumento · {decimal.format(camera.zoom)}×</span>
          <input type="range" min="0.5" max="2.8" step="0.05" value={camera.zoom}
            onChange={(event) => { const zoom = Number(event.target.value); setCamera((view) => ({ ...view, zoom })) }} />
        </label>
        {blob && <label className="field anatomy-zoom"><span>Posición del ciclo de nado</span>
          <input type="range" min="0" max="4" step="0.05" value={pose} onChange={(event) => setPose(Number(event.target.value))} />
        </label>}
      </div>
      <div className={'anatomy-models' + (other ? ' comparing' : '')}>
        <AnatomyViewport model={primary} title={displayName(world, animal) + ' · ' + entityLabel(animal)} {...{ camera, layer, reference }}
          selected={current.id} onCamera={setCamera} onSelect={selectBone} />
        {relative && other && <AnatomyViewport model={other} title={relative.label + ' · ' + entityLabel(relative.animal)} {...{ camera, layer, reference }}
          selected={current.id} onCamera={setCamera} onSelect={selectBone} />}
      </div>
      <p className="field-hint anatomy-hint">Arrastra el modelo o usa las flechas para girarlo. Selecciona {blob ? 'una estructura' : 'un hueso'} para ver su medida y sus genes.</p>
      <dl className="quick-facts anatomy-facts">
        <div><dt>Torso · largo × ancho</dt><dd>{cm(primary.torsoLength)} × {cm(primary.torsoWidth)}</dd>{other && <dd>{relative?.label} · {cm(other.torsoLength)} × {cm(other.torsoWidth)}</dd>}</div>
        {measurements.map(([label, value, compared]) => <div key={label}><dt>{label}</dt><dd>{value}</dd>{other && <dd>{relative?.label} · {compared}</dd>}</div>)}
        {swim && <>
          <div><dt>Factor de velocidad por el esqueleto</dt><dd>{decimal.format(swim.swimFactor)}×</dd>
            {comparisonSwim && <dd>{relative?.label} · {decimal.format(comparisonSwim.swimFactor)}×</dd>}</div>
          <div><dt>Energía por kilómetro</dt><dd>{decimal.format(swim.energyPerKm)} puntos</dd>
            {comparisonSwim && <dd>{relative?.label} · {decimal.format(comparisonSwim.energyPerKm)} puntos</dd>}</div>
          <div><dt>Movimiento terrestre</dt><dd>{swim.canWalk ? `Sí · salto ${decimal.format(swim.jumpRangeKm * 1000)} m` : 'Sin apoyo suficiente'}</dd></div>
          <div><dt>Vuelo</dt><dd>{swim.canFly ? 'Sí · alas funcionales' : 'Sin alas funcionales'}</dd></div>
          <div><dt>Aletas · aguijones</dt><dd>{decimal.format(swim.appendages.fins)} · {decimal.format(swim.appendages.spikes)}</dd></div>
        </>}
      </dl>
      {blob && animal.bodyChange && <p className="field-hint"><strong>Mutación en este individuo</strong> · {bodyChangeLabels[animal.bodyChange.kind]} · {animal.bodyChange.part}</p>}
      <div className="anatomy-bone">
        <label className="field"><span>{blob ? 'Estructura seleccionada' : 'Hueso seleccionado'}</span>
          <select value={current.id} onChange={(event) => selectBone(event.target.value)}>
            {Object.entries(regions).map(([region, label]) => (
              <optgroup key={region} label={label}>
                {[...catalog.values()].filter((bone) => bone.region === region)
                  .map((bone) => <option key={bone.id} value={bone.id}>{bone.name}</option>)}
              </optgroup>
            ))}
          </select>
        </label>
        <p className="field-hint">{entityLabel(animal)} · {primaryBone ? cm(boneLength(primaryBone)) : 'Sin equivalente'}
          {other && <> · {relative?.label} · {comparedBone ? cm(boneLength(comparedBone)) : 'Sin equivalente'}</>}
        </p>
        <p className="field-hint"><strong>Genes asociados</strong> · {current.loci.map((locus) => species[animal.species].genes[locus]).join(' · ')}</p>
        {current.structure && <p className="field-hint">Estructura heredable · {current.structure}</p>}
      </div>
    </section>
  )
}
