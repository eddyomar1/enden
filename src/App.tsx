import {
  Activity, BookOpen, ChartNoAxesCombined, CircleHelp, FastForward, GitFork, Pause, Play,
  SkipForward, SlidersHorizontal, Sprout, Sun,
} from 'lucide-react'
import { useEffect, useReducer, useState } from 'react'
import { EcosystemMap } from './components/Map.tsx'
import { Inspector } from './components/Inspector.tsx'
import { Populations, SpeciesCards } from './components/Population.tsx'
import { Journal } from './components/Journal.tsx'
import { Environment, Experiment, Guide, Modal, Restart } from './components/Dialogs.tsx'
import { fitCamera } from './components/atlas.ts'
import { advanceWorld, createWorld, DAYS_PER_SEASON, DEFAULT_SEED, introduce, seasonOf, setAllele, setClimate, setCrossing, setMutationRate } from './simulation/world.ts'
import type { Climate, Entity, World } from './simulation/world.ts'
import type { SpeciesId } from './simulation/species.ts'
import type { ZoneId } from './simulation/terrain.ts'

type Lab = { world: World; reference: World | null; forkDay: number | null; release: { species: SpeciesId; count: number } | null }
type Action =
  | { type: 'advance'; days: number }
  | { type: 'environment'; zone: ZoneId; climate: Climate; mutation: number }
  | { type: 'connect'; open: boolean }
  | { type: 'allele'; id: number; strand: 0 | 1; locus: number; value: number }
  | { type: 'introduce'; species: SpeciesId; zone: ZoneId; count: number }
  | { type: 'fork' }
  | { type: 'discard' }
  | { type: 'reset'; world: World }

function reduce(lab: Lab, action: Action): Lab {
  const world = lab.world
  switch (action.type) {
    case 'advance':
      return {
        ...lab, world: advanceWorld(world, action.days),
        reference: lab.reference ? advanceWorld(lab.reference, action.days) : null,
      }
    case 'environment':
      return { ...lab, world: setMutationRate(setClimate(world, action.zone, action.climate), action.mutation) }
    case 'connect':
      return { ...lab, world: setCrossing(world, action.open) }
    case 'allele':
      return { ...lab, world: setAllele(world, action.id, action.strand, action.locus, action.value) }
    case 'introduce': {
      const next = introduce(world, action.species, action.zone, action.count)
      return { ...lab, world: next, release: { species: action.species, count: next.active.length - world.active.length } }
    }
    case 'fork':
      return lab.reference ? lab : { ...lab, reference: world, forkDay: world.day }
    case 'discard':
      return { ...lab, reference: null, forkDay: null }
    case 'reset':
      return { world: action.world, reference: null, forkDay: null, release: null }
  }
}

const views = [
  { id: 'simulation', title: 'Simulación', icon: Activity },
  { id: 'populations', title: 'Poblaciones', icon: ChartNoAxesCombined },
  { id: 'journal', title: 'Bitácora', icon: BookOpen },
] as const
type View = (typeof views)[number]['id']
type Dialog = 'environment' | 'experiment' | 'guide' | 'reset'

const headings: Record<View, { title: string; description: string }> = {
  simulation: { title: 'Archipiélago de Enden', description: 'Selecciona un animal o una planta para explorar su historia.' },
  populations: { title: 'Poblaciones', description: 'Consulta cómo cambian las especies a lo largo de los días.' },
  journal: { title: 'Bitácora', description: 'Consulta nacimientos, interacciones e intervenciones en el mundo.' },
}
const dialogTitles: Record<Dialog, string> = {
  environment: 'Controles del entorno',
  experiment: 'Comparar futuros',
  guide: 'Guía de campo',
  reset: 'Nuevo mundo',
}

function initialSelection(world: World) {
  const candidates = world.active.map((id) => world.entities[id]).filter((entity) => entity.species === 'deer' && entity.generation > 1 && entity.zone === 'valley')
  return candidates.sort((first, second) => Math.hypot(first.x - 400, first.y - 277) - Math.hypot(second.x - 400, second.y - 277))[0]?.id
    ?? world.active[0] ?? null
}

function Timeline({ day, running, speed, toggle, changeSpeed, step, nextSeason }: {
  day: number
  running: boolean
  speed: number
  toggle: () => void
  changeSpeed: (value: number) => void
  step: () => void
  nextSeason: () => void
}) {
  return (
    <section className="panel timeline" aria-label="Controles de tiempo">
      <div className="clock-date">
        <span className="season-icon"><Sun size={19} /></span>
        <div><strong>Día {String(day).padStart(3, '0')}</strong><small>{seasonOf(day)} · Año {Math.floor(day / 120) + 1}</small></div>
      </div>
      <div className="time-actions">
        <button className="icon-button playback" title={running ? 'Pausar' : 'Reproducir'} aria-label={running ? 'Pausar' : 'Reproducir'} onClick={toggle}>
          {running ? <Pause size={19} fill="currentColor" /> : <Play size={19} fill="currentColor" />}
        </button>
        <button className="icon-button time-step" title="Avanzar un día" aria-label="Avanzar un día" onClick={step}><SkipForward size={18} /></button>
        <button className="icon-button time-step season-step" title="Siguiente estación" aria-label="Siguiente estación" onClick={nextSeason}><FastForward size={17} /></button>
      </div>
      <div className="speed-picker" aria-label="Velocidad de la simulación">
        {[1, 5, 20].map((value) => <button key={value} aria-pressed={speed === value} onClick={() => changeSpeed(value)}>{value}×</button>)}
      </div>
      <span className={running ? 'timeline-state running' : 'timeline-state'}><i />{running ? 'En curso' : 'En pausa'}</span>
    </section>
  )
}

export default function App() {
  const [lab, dispatch] = useReducer(reduce, DEFAULT_SEED, (seed) => ({ world: createWorld(seed), reference: null, forkDay: null, release: null }))
  const { world, reference, forkDay, release } = lab
  const [view, setView] = useState<View>('simulation')
  const [dialog, setDialog] = useState<Dialog | null>(null)
  const [running, setRunning] = useState(false)
  const [speed, setSpeed] = useState(1)
  const [selected, setSelected] = useState(() => initialSelection(world))
  const [camera, setCamera] = useState(fitCamera)
  const [selectedSpecies, setSelectedSpecies] = useState<SpeciesId>('deer')
  const heading = headings[view]
  const notice = release?.species === selectedSpecies
    ? release.count > 0 ? 'Se introdujeron ' + release.count + ' individuos.' : 'El ecosistema alcanzó la capacidad de este grupo.'
    : ''

  useEffect(() => {
    if (!running) return
    const handle = window.setInterval(() => dispatch({ type: 'advance', days: speed }), 650)
    return () => window.clearInterval(handle)
  }, [running, speed])

  useEffect(() => {
    function shortcut(event: KeyboardEvent) {
      if (dialog || event.code !== 'Space' || event.repeat) return
      if ((event.target as HTMLElement | null)?.closest('button, input, select, textarea, a, summary, [contenteditable]')) return
      event.preventDefault()
      setRunning((value) => !value)
    }
    window.addEventListener('keydown', shortcut)
    return () => window.removeEventListener('keydown', shortcut)
  }, [dialog])

  function advance(days: number) {
    setRunning(false)
    dispatch({ type: 'advance', days })
  }

  function inspect(id: number) {
    setSelected(id)
    setCamera(fitCamera)
    setView('simulation')
  }

  function openPopulations(id: SpeciesId) {
    setSelectedSpecies(id)
    setView('populations')
  }

  function focus(entity: Entity) {
    setCamera({ center: { x: entity.x, y: entity.y }, scale: 1.75 })
  }

  function reset(seed: number) {
    const next = createWorld(seed)
    dispatch({ type: 'reset', world: next })
    setRunning(false)
    setSpeed(1)
    setCamera(fitCamera)
    setSelected(initialSelection(next))
    setSelectedSpecies('deer')
    setView('simulation')
    setDialog(null)
  }

  const timeline = <Timeline day={world.day} running={running} speed={speed} toggle={() => setRunning((value) => !value)}
    changeSpeed={setSpeed} step={() => advance(1)} nextSeason={() => advance(DAYS_PER_SEASON - world.day % DAYS_PER_SEASON)} />

  return (
    <div className="app-shell">
      <header className="site-header">
        <div className="header-wrap">
          <button className="brand" onClick={() => setView('simulation')} aria-label="Enden, ir a la simulación">
            <span className="brand-icon"><Sprout size={23} strokeWidth={1.75} /></span>
            <span>enden<span className="brand-period">.</span></span>
          </button>
          <nav className="main-nav" aria-label="Vistas del laboratorio">
            {views.map(({ id, title, icon: Icon }) => (
              <button key={id} aria-current={view === id ? 'page' : undefined} onClick={() => setView(id)}>
                <Icon size={16} /><span>{title}</span>
              </button>
            ))}
          </nav>
          <div className="header-tools">
            <span className="local-state"><i /> Sesión local</span>
            <button className="icon-button guide-button" aria-label="Abrir guía de campo" title="Guía de campo" onClick={() => setDialog('guide')}><CircleHelp size={20} /></button>
          </div>
        </div>
      </header>

      <main className="workspace">
        <section className="page-heading">
          <div>
            <div className="eyebrow"><Sprout size={14} /> Simulador de evolución</div>
            <h1>{heading.title}</h1>
            <p>{heading.description}</p>
          </div>
          <div className="page-actions">
            <button className={'button secondary' + (reference ? ' comparing' : '')} onClick={() => setDialog('experiment')}><GitFork size={17} />{reference ? 'Ver comparación' : 'Comparar'}</button>
            <button className="button primary" onClick={() => setDialog('environment')}><SlidersHorizontal size={17} /> Entorno</button>
          </div>
        </section>

        {view === 'simulation' && (
          <>
            <div className="simulation-grid">
              <div className="simulation-main">
                <EcosystemMap world={world} selected={selected} onSelect={setSelected} camera={camera} onCamera={setCamera} />
                {timeline}
              </div>
              <Inspector world={world} selected={selected} onSelect={setSelected} onFocus={focus}
                onEdit={(id, strand, locus, value) => dispatch({ type: 'allele', id, strand, locus, value })} />
            </div>
            <SpeciesCards world={world} onOpen={openPopulations} />
          </>
        )}
        {view !== 'simulation' && <div className="secondary-timeline">{timeline}</div>}
        {view === 'populations' && <Populations world={world} selectedSpecies={selectedSpecies} notice={notice} inspect={inspect}
          onSpecies={setSelectedSpecies} introduce={(id, zone, count) => dispatch({ type: 'introduce', species: id, zone, count })} />}
        {view === 'journal' && <Journal world={world} inspect={inspect} />}
        <footer className="workspace-footer">
          <span>Enden <span className="footer-separator">/</span> Laboratorio de evolución</span>
          <button className="text-button" title="Crear un mundo con esta u otra semilla" onClick={() => setDialog('reset')}>Semilla {world.seed}</button>
        </footer>
      </main>

      {dialog && <Modal title={dialogTitles[dialog]} onClose={() => setDialog(null)}>
        {dialog === 'environment' && <Environment world={world} apply={(zone, climate, mutation) => dispatch({ type: 'environment', zone, climate, mutation })}
          connect={(open) => dispatch({ type: 'connect', open })} />}
        {dialog === 'experiment' && <Experiment world={world} reference={reference} forkDay={forkDay}
          onFork={() => { setRunning(false); dispatch({ type: 'fork' }) }} onDiscard={() => dispatch({ type: 'discard' })}
          onAdvance={() => advance(10)} onEnvironment={() => setDialog('environment')} />}
        {dialog === 'guide' && <Guide reset={() => setDialog('reset')} />}
        {dialog === 'reset' && <Restart seed={world.seed} onReset={reset} />}
      </Modal>}
    </div>
  )
}
