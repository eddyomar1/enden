import { ArrowUpRight, ChartNoAxesCombined, GitFork, Leaf, Plus, UsersRound } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { habitatLabels, isBasal, scenarioSpecies, species } from '../simulation/species.ts'
import type { Scenario, SpeciesId } from '../simulation/species.ts'
import { displayName, entityLabel, lineageName, sexLabels } from '../simulation/world.ts'
import type { Census, Reading, Sample, World } from '../simulation/world.ts'
import { zoneIds, zones } from '../simulation/terrain.ts'
import type { ZoneId } from '../simulation/terrain.ts'
import { adultSize, formatLength, formatMass, individualMassKg } from '../simulation/scale.ts'
import { percent } from './Inspector.tsx'
import { corpseMeals, primordialPatches, soupEndDay, soupNutrients } from '../simulation/blob.ts'
import { nutrientZoneRadius } from '../simulation/nutrients.ts'
import { isBite } from '../simulation/bite.ts'

type ZoneFilter = 'all' | ZoneId
type Metric = keyof Reading

const metricLabels: Record<Metric, string> = {
  count: 'Abundancia',
  trait: 'Rasgo heredado',
  compound: 'Carga química',
}

function seriesAt(sample: Sample, zone: ZoneFilter): Census {
  return zone === 'all' ? sample.all : sample.zones[zone]
}

function HistoryChart({ samples, zone, metric, focus, day, scenario }: {
  samples: Sample[]; zone: ZoneFilter; metric: Metric; focus: SpeciesId; day: number; scenario: Scenario
}) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const [size, setSize] = useState({ width: 0, height: 0 })
  useEffect(() => {
    const element = canvas.current
    if (!element) return
    const resize = new ResizeObserver(([entry]) => setSize({ width: entry.contentRect.width, height: entry.contentRect.height }))
    resize.observe(element)
    return () => resize.disconnect()
  }, [])
  useEffect(() => {
    const element = canvas.current
    if (!element || !size.width || !size.height) return
    const ratio = Math.min(devicePixelRatio || 1, 2)
    element.width = size.width * ratio
    element.height = size.height * ratio
    const ctx = element.getContext('2d')
    if (!ctx) return
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0)

    const left = 43
    const top = 15
    const right = size.width - 15
    const bottom = size.height - 29
    const oldest = samples[0].day
    const newest = samples.at(-1)!.day
    const peers = scenarioSpecies[scenario].filter((id) => species[id].habitat === species[focus].habitat)
    const max = metric === 'count'
      ? Math.max(20, Math.ceil(Math.max(...samples.flatMap((sample) => peers.map((id) => seriesAt(sample, zone)[id].count))) / 20) * 20)
      : metric === 'trait'
        ? Math.max(1, Math.ceil(Math.max(...samples.flatMap((sample) => peers.map((id) => seriesAt(sample, zone)[id].trait)))))
        : 1
    const x = (reading: number) => left + (reading - oldest) / Math.max(1, newest - oldest) * (right - left)
    const y = (reading: number) => bottom - reading / max * (bottom - top)
    ctx.font = '11px "DM Sans Variable", sans-serif'
    ctx.textBaseline = 'middle'
    for (let line = 0; line <= 4; line++) {
      const reading = line / 4 * max
      ctx.fillStyle = '#9aa99d'
      ctx.fillText(metric === 'count' ? String(Math.round(reading)) : percent(reading), 0, y(reading))
      ctx.strokeStyle = '#314138'
      ctx.beginPath()
      ctx.moveTo(left, y(reading))
      ctx.lineTo(right, y(reading))
      ctx.stroke()
    }
    for (let tick = 0; tick <= 4; tick++) {
      const date = Math.round(oldest + (newest - oldest) * tick / 4)
      ctx.fillText(String(date), Math.max(left, x(date) - 10), bottom + 17)
    }
    for (const id of [...peers.filter((id) => id !== focus), focus]) {
      ctx.strokeStyle = species[id].color + (id === focus ? '' : '63')
      ctx.lineWidth = id === focus ? 2.5 : 1
      ctx.beginPath()
      let hasPoint = false
      for (const sample of samples) {
        const reading = seriesAt(sample, zone)[id]
        if (metric !== 'count' && !reading.count) {
          hasPoint = false
          continue
        }
        if (hasPoint) ctx.lineTo(x(sample.day), y(reading[metric]))
        else ctx.moveTo(x(sample.day), y(reading[metric]))
        hasPoint = true
      }
      ctx.stroke()
    }
    ctx.strokeStyle = '#e7edd98c'
    ctx.setLineDash([4, 4])
    ctx.beginPath()
    ctx.moveTo(x(day), top)
    ctx.lineTo(x(day), bottom)
    ctx.stroke()
    ctx.setLineDash([])
  }, [samples, zone, metric, focus, day, size, scenario])
  return <canvas className="history-chart" ref={canvas} role="img" aria-label={'Historial de ' + metricLabels[metric].toLowerCase() + ' por especie. El selector de día permite consultar las cifras.'} />
}

type Props = {
  world: World
  selectedSpecies: SpeciesId
  onSpecies: (id: SpeciesId) => void
  inspect: (id: number) => void
  introduce: (id: SpeciesId, zone: ZoneId, count: number) => void
  notice: string
}

function EvolvedPopulations({ world, inspect }: Pick<Props, 'world' | 'inspect'>) {
  const counts = world.history.at(-1)!.lineages
  const representatives = new Map<string, number>()
  for (const id of world.active) {
    const entity = world.entities[id]
    if (entity.kind === 'fauna' && entity.lineage && !representatives.has(entity.lineage)) representatives.set(entity.lineage, id)
  }
  const groups = Object.values(world.lineages).reverse()
  return (
    <section className="panel data-panel speciation-panel" aria-label="Especies y linajes">
      <div className="sub-panel-head">
        <div className="panel-title"><GitFork size={18} /><h2>Especies y linajes</h2></div>
      </div>
      <div className="data-content">
        {groups.every((group) => !group.parent) && <p className="field-hint">Las especies nuevas aparecerán aquí cuando sus poblaciones queden aisladas genéticamente.</p>}
        <ul className="lineage-cards">
          {groups.map((group) => {
            const parent = group.parent ? world.lineages[group.parent] : null
            const representative = representatives.get(group.id) ?? group.specimen
            return (
              <li key={group.id}>
                <div>
                  <strong>{lineageName(group)} · {counts[group.id] ?? 0} vivos</strong>
                  <small>{parent ? `Se separó de ${lineageName(parent)} el día ${group.day}` : 'Población ancestral'}</small>
                </div>
                {representative !== null && world.entities[representative] && (
                  <button className="quiet-button" onClick={() => inspect(representative)} aria-label={`Inspeccionar ${lineageName(group)}`}>
                    {entityLabel(world.entities[representative])}<ArrowUpRight size={13} />
                  </button>
                )}
              </li>
            )
          })}
        </ul>
      </div>
    </section>
  )
}

export function Populations({ world, selectedSpecies, onSpecies, inspect, introduce, notice }: Props) {
  const primordial = world.scenario === 'primordial'
  const corpses = Object.values(world.corpses)
  const [zone, setZone] = useState<ZoneFilter>('all')
  const [metric, setMetric] = useState<Metric>('count')
  const [historicalDay, setHistoricalDay] = useState<number | null>(null)
  const [releaseZone, setReleaseZone] = useState<ZoneId>('valley')
  const [count, setCount] = useState(5)
  const catalogue = scenarioSpecies[world.scenario]
  const habitat = species[selectedSpecies].habitat
  const releaseZones = zoneIds.filter((id) => zones[id].habitat === habitat)
  const targetZone = releaseZones.includes(releaseZone) ? releaseZone : releaseZones[0]
  const activeMetric = habitat === 'sea' && metric === 'compound' ? 'count' : metric
  const samples = world.history
  const oldest = samples[0].day
  const day = Math.max(oldest, historicalDay ?? world.day)
  const sample = samples.find((item) => item.day === day) ?? samples.at(-1)!
  const view = seriesAt(sample, zone)
  const lastWeek = seriesAt(samples.find((item) => item.day === sample.day - 7) ?? samples[0], zone)
  const visibleSpecies = catalogue.filter((id) => zone === 'all' || species[id].habitat === zones[zone].habitat)
  const organisms = useMemo(() => world.active.filter((id) => {
    const entity = world.entities[id]
    return entity.species === selectedSpecies && (zone === 'all' || zone === entity.zone)
  }), [world.active, world.entities, selectedSpecies, zone])
  const sexes = { female: 0, male: 0, asexual: 0 }
  let larvae = 0
  for (const id of organisms) {
    const entity = world.entities[id]
    if (entity.kind === 'fauna') sexes[entity.sex]++
    if (isBite(entity) && entity.bite.stage === 'larva') larvae++
  }
  const survivingBanks = primordialPatches.filter(({ element, endDay }) => element === 'biofilm' && endDay !== undefined && sample.day < endDay)
  const maxBlobMassKg = selectedSpecies === 'blob' && organisms.length
    ? Math.max(...organisms.map((id) => individualMassKg(world, world.entities[id]))) : null

  function release(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    introduce(selectedSpecies, targetZone, count)
  }

  function changeZone(next: ZoneFilter) {
    setZone(next)
    if (next === 'all' || zones[next].habitat === habitat) return
    const firstSpecies = catalogue.find((id) => species[id].habitat === zones[next].habitat)
    if (firstSpecies) onSpecies(firstSpecies)
  }

  return (
    <div className="dashboard-grid">
      {world.scenario === 'evolution' && <EvolvedPopulations world={world} inspect={inspect} />}
      <section className="panel data-panel">
        <div className="sub-panel-head">
          <div className="panel-title"><ChartNoAxesCombined size={18} /><h2>{world.scenario === 'evolution' ? 'Poblaciones por origen' : 'Evolución de las poblaciones'}</h2></div>
          {!primordial && <label className="field compact"><span>Zona</span>
            <select aria-label="Zona de la gráfica" value={zone} onChange={(event) => changeZone(event.target.value as ZoneFilter)}>
              <option value="all">Todo el planeta</option>
              {zoneIds.map((id) => <option key={id} value={id}>{zones[id].name}</option>)}
            </select>
          </label>}
        </div>
        <div className="data-content">
          <div className="population-chart-controls">
            <div className="segmented" aria-label="Variable de la gráfica">
              {(['count', 'trait', 'compound'] as const).filter((id) => habitat === 'land' || id !== 'compound').map((id) => (
                <button key={id} onClick={() => setMetric(id)} aria-pressed={activeMetric === id}>{metricLabels[id]}</button>
              ))}
            </div>
            <span>{habitatLabels[habitat]}</span>
          </div>
          <HistoryChart samples={samples} zone={zone} metric={activeMetric} focus={selectedSpecies} day={sample.day} scenario={world.scenario} />
          <div className="history-scrub">
            <label htmlFor="history-day">Día <strong>{sample.day}</strong></label>
            <input id="history-day" aria-label="Día de la gráfica" type="range" min={oldest} max={world.day} value={sample.day} onChange={(event) => setHistoricalDay(Number(event.target.value))} />
            <button className="text-button" type="button" onClick={() => setHistoricalDay(null)}>Hoy</button>
          </div>
          <div className="population-readings">
            {visibleSpecies.map((id) => {
              const variation = view[id].count - lastWeek[id].count
              return (
              <button key={id} aria-pressed={id === selectedSpecies} onClick={() => onSpecies(id)}
                title={activeMetric === 'trait' ? species[id].genes[species[id].observedGene] : undefined}>
                <i className={'legend-dot ' + species[id].kind} style={{ background: species[id].color }} />
                <span>{species[id].name}</span>
                <strong>{activeMetric === 'count' ? view[id].count : view[id].count ? percent(view[id][activeMetric]) : '—'}</strong>
                {activeMetric === 'count' && <small className={'population-delta' + (variation < 0 ? ' decline' : '')}
                  title="Variación en hasta siete días">{variation > 0 ? '+' : ''}{variation}</small>}
              </button>
              )
            })}
          </div>
          <p className="field-hint">
            {activeMetric === 'trait' && (species[selectedSpecies].name + ' · ' + species[selectedSpecies].genes[species[selectedSpecies].observedGene] + ' en promedio.')}
            {activeMetric === 'compound' && 'Concentración media en el brezo y carga acumulada en los herbívoros terrestres.'}
          </p>
          {primordial && <p className="field-hint">Nutrientes de la Sopa el día {sample.day} · {percent(soupNutrients(sample.day))}. Se agotan por completo el día {soupEndDay}.</p>}
          {primordial && <p className="field-hint">Bancos temporales de biofilm activos · {survivingBanks.length + primordialPatches.filter((patch) => patch.refuge && sample.day > 0 && sample.day < (patch.endDay ?? 0)).length}
            {survivingBanks.length > 0 && ` · próximo agotamiento el día ${survivingBanks[0].endDay}`}</p>}
        </div>
      </section>
      <aside className="panel data-panel">
        <div className="sub-panel-head">
          <div className="panel-title"><UsersRound size={18} /><h2>{species[selectedSpecies].name}</h2></div>
        </div>
        <div className="data-content">
          <dl className="quick-facts population-size"><div><dt>{isBasal(selectedSpecies) ? 'Masa ancestral de referencia' : 'Masa adulta de referencia'}</dt><dd>{formatMass(adultSize[selectedSpecies].massKg)}</dd></div>{maxBlobMassKg !== null && <div><dt>Mayor masa actual</dt><dd>{formatMass(maxBlobMassKg)}</dd></div>}<div><dt>{isBasal(selectedSpecies) ? 'Longitud ancestral de referencia' : 'Tamaño adulto promedio'}</dt><dd>{formatLength(adultSize[selectedSpecies].lengthM)}</dd></div></dl>
          <div className="panel-reading"><strong>{organisms.length}</strong><span>individuos vivos en {zone === 'all' ? 'todo el planeta' : zones[zone].name}</span></div>
          {selectedSpecies === 'bite' && <p className="field-hint">Bits (larvas) · {larvae} / Bites (adultos) · {organisms.length - larvae}</p>}
          {species[selectedSpecies].kind === 'fauna' && (
            <p className="field-hint">{sexes.female} {sexes.female === 1 ? 'hembra' : 'hembras'} · {sexes.male} {sexes.male === 1 ? 'macho' : 'machos'}{sexes.asexual > 0 && ` · ${sexes.asexual} ${sexes.asexual === 1 ? 'asexual' : 'asexuales'}`}</p>
          )}
          {organisms.length ? (
            <div className="organism-list" aria-label="Organismos vivos">
              {organisms.map((id) => {
                const entity = world.entities[id]
                return (
                  <button className="quiet-button" key={id} onClick={() => inspect(id)}>
                    {entityLabel(entity)}{isBite(entity) && ` · ${displayName(world, entity)}`}{entity.kind === 'fauna' && ` · ${sexLabels[entity.sex]}`}<ArrowUpRight size={13} />
                  </button>
                )
              })}
            </div>
          ) : <p className="small-empty">No quedan individuos vivos en esta zona.</p>}
          {primordial && <details className="corpse-list">
            <summary>Zonas de nutrientes por descomposición ({world.nutrients.zones.length}) · pendientes ({world.nutrients.pending?.length ?? 0})</summary>
            {world.nutrients.zones.length ? <ul className="organism-list">
              {world.nutrients.zones.map((area) => <li key={area.id}>Zona {area.id}{area.isolated ? ' · dividida' : ''} · {Math.round(area.remaining)} de {Math.round(area.initial)} puntos
                {' · '}{nutrientZoneRadius(area, world.day).toFixed(1).replace('.', ',')} km de radio
                {' · '}{Math.round(area.driftKmPerDay ?? 0)} km/día</li>)}
            </ul> : <p className="small-empty">No hay zonas activas.</p>}
          </details>}
          {primordial && <details className="corpse-list">
            <summary>Cadáveres ({corpses.length})</summary>
            {corpses.length ? <div className="organism-list" aria-label="Cadáveres">
              {corpses.map(({ id, expires, eaters, reservedBy }) => <button className="quiet-button" key={id} onClick={() => inspect(id)}>
                {displayName(world, world.entities[id])} · {entityLabel(world.entities[id])} · {reservedBy === undefined
                  ? `${eaters.length}/${corpseMeals} comidas · vence día ${expires}` : 'Reservado por un Bite'}<ArrowUpRight size={13} />
              </button>)}
            </div> : <p className="small-empty">No hay cadáveres disponibles.</p>}
          </details>}
          {!primordial && <form className="release-form" onSubmit={release}>
            <div className="panel-title"><Leaf size={16} /><h3>Introducir fundadores</h3></div>
            <div className="release-fields">
              <label className="field"><span>Zona</span>
                <select aria-label="Zona de introducción" value={targetZone} onChange={(event) => setReleaseZone(event.target.value as ZoneId)}>
                  {releaseZones.map((id) => <option key={id} value={id}>{zones[id].name}</option>)}
                </select>
              </label>
              <label className="field"><span>Cantidad</span>
                <input type="number" min="1" max="25" required value={count || ''} onChange={(event) => setCount(Number(event.target.value))} />
              </label>
            </div>
            <button className="button primary" type="submit"><Plus size={16} /> Introducir</button>
            {notice && <p className="field-hint" role="status">{notice}</p>}
          </form>}
        </div>
      </aside>
    </div>
  )
}
