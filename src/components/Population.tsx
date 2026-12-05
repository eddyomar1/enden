import { ArrowDownRight, ArrowRight, ArrowUpRight, ChartNoAxesCombined, Leaf, Plus, UsersRound } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { habitatLabels, species, speciesIds } from '../simulation/species.ts'
import type { SpeciesId } from '../simulation/species.ts'
import { entityLabel } from '../simulation/world.ts'
import type { Census, Reading, Sample, World } from '../simulation/world.ts'
import { zoneIds, zones } from '../simulation/terrain.ts'
import type { ZoneId } from '../simulation/terrain.ts'
import { percent } from './Inspector.tsx'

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

function Sparkline({ history, id }: { history: Sample[]; id: SpeciesId }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const ctx = ref.current?.getContext('2d')
    if (!ctx) return
    const values = history.slice(-38).map((sample) => sample.all[id].count)
    if (values.length < 2) return
    const low = Math.min(...values) - 2
    const high = Math.max(...values) + 2
    ctx.setTransform(2, 0, 0, 2, 0, 0)
    ctx.clearRect(0, 0, 80, 33)
    ctx.beginPath()
    values.forEach((value, index) => {
      const x = 2 + index / (values.length - 1) * 76
      const y = 31 - (value - low) / (high - low) * 28
      if (index === 0) ctx.moveTo(x, y)
      else ctx.lineTo(x, y)
    })
    ctx.strokeStyle = species[id].color
    ctx.lineWidth = 1.15
    ctx.stroke()
    ctx.lineTo(78, 33)
    ctx.lineTo(2, 33)
    ctx.closePath()
    const wash = ctx.createLinearGradient(0, 2, 0, 34)
    wash.addColorStop(0, species[id].color + '4f')
    wash.addColorStop(1, species[id].color + '00')
    ctx.fillStyle = wash
    ctx.fill()
  }, [history, id])
  return <canvas ref={ref} className="sparkline" width={160} height={66} aria-hidden="true" />
}

export function SpeciesCards({ world, onOpen }: { world: World; onOpen: (id: SpeciesId) => void }) {
  const current = world.history.at(-1)!
  const earlier = world.history.at(-8) ?? world.history[0]
  return (
    <section className="species-overview" aria-labelledby="overview-title">
      <div className="section-heading">
        <h2 id="overview-title">Pulso del ecosistema</h2>
        <button className="text-button" onClick={() => onOpen('deer')}>Ver poblaciones <ArrowRight size={15} /></button>
      </div>
      {(['land', 'sea'] as const).map((habitat) => (
        <div className="population-habitat" key={habitat}>
          <h3>{habitatLabels[habitat]}</h3>
          <div className="species-cards">
          {speciesIds.filter((id) => species[id].habitat === habitat).map((id) => {
          const definition = species[id]
          const count = current.all[id].count
          const delta = count - earlier.all[id].count
          return (
            <button className="species-card" key={id} onClick={() => onOpen(id)} aria-label={'Ver población de ' + definition.name}>
              <div className="species-card-label">
                <i className={'legend-dot ' + definition.kind} style={{ background: definition.color }} />
                <span>{definition.name}</span>
                <ArrowUpRight className="species-link" size={14} />
              </div>
              <div className="species-card-values">
                <strong>{count}</strong>
                <span className={delta < 0 ? 'trend decline' : 'trend'} title="Cambio en los últimos siete días">
                  {delta < 0 ? <ArrowDownRight size={13} /> : delta > 0 ? <ArrowUpRight size={13} /> : null}
                  {delta > 0 ? '+' : ''}{delta}
                </span>
                <Sparkline history={world.history} id={id} />
              </div>
            </button>
          )
          })}
          </div>
        </div>
      ))}
    </section>
  )
}

function HistoryChart({ samples, zone, metric, focus, day }: {
  samples: Sample[]; zone: ZoneFilter; metric: Metric; focus: SpeciesId; day: number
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
    const peers = speciesIds.filter((id) => species[id].habitat === species[focus].habitat)
    const max = metric === 'count'
      ? Math.max(20, Math.ceil(Math.max(...samples.flatMap((sample) => peers.map((id) => seriesAt(sample, zone)[id].count))) / 20) * 20)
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
  }, [samples, zone, metric, focus, day, size])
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

export function Populations({ world, selectedSpecies, onSpecies, inspect, introduce, notice }: Props) {
  const [zone, setZone] = useState<ZoneFilter>('all')
  const [metric, setMetric] = useState<Metric>('count')
  const [historicalDay, setHistoricalDay] = useState<number | null>(null)
  const [releaseZone, setReleaseZone] = useState<ZoneId>('valley')
  const [count, setCount] = useState(5)
  const habitat = species[selectedSpecies].habitat
  const releaseZones = zoneIds.filter((id) => zones[id].habitat === habitat)
  const targetZone = releaseZones.includes(releaseZone) ? releaseZone : releaseZones[0]
  const activeMetric = habitat === 'sea' && metric === 'compound' ? 'count' : metric
  const samples = world.history
  const oldest = samples[0].day
  const day = Math.max(oldest, historicalDay ?? world.day)
  const sample = samples.find((item) => item.day === day) ?? samples.at(-1)!
  const view = seriesAt(sample, zone)
  const visibleSpecies = speciesIds.filter((id) => zone === 'all' || species[id].habitat === zones[zone].habitat)
  const organisms = useMemo(() => world.active.filter((id) => {
    const entity = world.entities[id]
    return entity.species === selectedSpecies && (zone === 'all' || zone === entity.zone)
  }), [world.active, world.entities, selectedSpecies, zone])

  function release(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    introduce(selectedSpecies, targetZone, count)
  }

  function changeZone(next: ZoneFilter) {
    setZone(next)
    if (next === 'all' || zones[next].habitat === habitat) return
    const firstSpecies = speciesIds.find((id) => species[id].habitat === zones[next].habitat)
    if (firstSpecies) onSpecies(firstSpecies)
  }

  return (
    <div className="dashboard-grid">
      <section className="panel data-panel">
        <div className="sub-panel-head">
          <div className="panel-title"><ChartNoAxesCombined size={18} /><h2>Evolución de las poblaciones</h2></div>
          <label className="field compact"><span>Zona</span>
            <select aria-label="Zona de la gráfica" value={zone} onChange={(event) => changeZone(event.target.value as ZoneFilter)}>
              <option value="all">Todo el planeta</option>
              {zoneIds.map((id) => <option key={id} value={id}>{zones[id].name}</option>)}
            </select>
          </label>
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
          <HistoryChart samples={samples} zone={zone} metric={activeMetric} focus={selectedSpecies} day={sample.day} />
          <div className="history-scrub">
            <label htmlFor="history-day">Día <strong>{sample.day}</strong></label>
            <input id="history-day" aria-label="Día de la gráfica" type="range" min={oldest} max={world.day} value={sample.day} onChange={(event) => setHistoricalDay(Number(event.target.value))} />
            <button className="text-button" type="button" onClick={() => setHistoricalDay(null)}>Hoy</button>
          </div>
          <div className="population-readings">
            {visibleSpecies.map((id) => (
              <button key={id} aria-pressed={id === selectedSpecies} onClick={() => onSpecies(id)}
                title={activeMetric === 'trait' ? species[id].genes[species[id].observedGene] : undefined}>
                <i className={'legend-dot ' + species[id].kind} style={{ background: species[id].color }} />
                <span>{species[id].name}</span>
                <strong>{activeMetric === 'count' ? view[id].count : view[id].count ? percent(view[id][activeMetric]) : '—'}</strong>
              </button>
            ))}
          </div>
          <p className="field-hint">
            {activeMetric === 'trait' && (species[selectedSpecies].name + ' · ' + species[selectedSpecies].genes[species[selectedSpecies].observedGene] + ' en promedio.')}
            {activeMetric === 'compound' && 'Concentración media en el brezo y carga acumulada en los herbívoros terrestres.'}
          </p>
        </div>
      </section>
      <aside className="panel data-panel">
        <div className="sub-panel-head">
          <div className="panel-title"><UsersRound size={18} /><h2>{species[selectedSpecies].name}</h2></div>
        </div>
        <div className="data-content">
          <div className="panel-reading"><strong>{organisms.length}</strong><span>individuos vivos en {zone === 'all' ? 'todo el planeta' : zones[zone].name}</span></div>
          {organisms.length ? (
            <div className="organism-list" aria-label="Organismos vivos">
              {organisms.map((id) => (
                <button className="quiet-button" key={id} onClick={() => inspect(id)}>
                  {entityLabel(world.entities[id])}<ArrowUpRight size={13} />
                </button>
              ))}
            </div>
          ) : <p className="small-empty">No quedan individuos vivos en esta zona.</p>}
          <form className="release-form" onSubmit={release}>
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
          </form>
        </div>
      </aside>
    </div>
  )
}
