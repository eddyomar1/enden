import {
  BookOpen, ChartNoAxesCombined, CircleHelp, FastForward, GitFork, Pause, Play,
  SkipForward, SlidersHorizontal, Sprout, Sun, Crosshair,
} from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { EcosystemMap } from './components/Map.tsx'
import { Inspector } from './components/Inspector.tsx'
import { Populations } from './components/Population.tsx'
import { Journal } from './components/Journal.tsx'
import { Environment, Experiment, Guide, Modal, Restart } from './components/Dialogs.tsx'
import { AnatomyViewer } from './components/Anatomy.tsx'
import { fitCamera, primordialCamera } from './components/atlas.ts'
import { seasonOf } from './simulation/world.ts'
import type { Entity, World } from './simulation/world.ts'
import type { Scenario, SpeciesId } from './simulation/species.ts'
import { applyUpdate } from './simulation/lab.ts'
import type { Action, LabUpdate } from './simulation/lab.ts'
import { hasAnatomy } from './simulation/anatomy.ts'
import { nextLivingDescendant } from './simulation/lineage.ts'
import { simulationTickMs } from './simulation/timing.ts'

type Dialog = 'populations' | 'journal' | 'environment' | 'experiment' | 'guide' | 'reset' | 'anatomy'
const dialogTitles: Record<Dialog, string> = {
  populations: 'Poblaciones', journal: 'Bitácora', environment: 'Entorno del planeta',
  experiment: 'Comparar futuros', guide: 'Guía de campo', reset: 'Nuevo mundo',
  anatomy: 'Anatomía del organismo',
}

function initialSelection(world: World) {
  return world.active.find((id) => world.entities[id].kind === 'fauna') ?? world.active[0] ?? null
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
  const [lab, setLab] = useState<(Omit<LabUpdate, 'world'> & { world: World }) | null>(null)
  const worker = useRef<Worker>(null)
  const pending = useRef(0)
  const [loadError, setLoadError] = useState(false)
  const [dialog, setDialog] = useState<Dialog | null>(null)
  const [running, setRunning] = useState(false)
  const [speed, setSpeed] = useState(1)
  const [selected, setSelected] = useState<number | null>(null)
  const [inspectorOpen, setInspectorOpen] = useState(false)
  const [following, setFollowing] = useState(false)
  const [autoRotate, setAutoRotate] = useState(() => !window.matchMedia('(prefers-reduced-motion: reduce)').matches)
  const [lineageRoot, setLineageRoot] = useState<number | null>(null)
  const [camera, setCamera] = useState(primordialCamera)
  const [selectedSpecies, setSelectedSpecies] = useState<SpeciesId>('blob')

  function dispatch(action: Action) {
    if (!worker.current) return
    pending.current++
    worker.current.postMessage(action)
  }

  useEffect(() => {
    let cancelled = false
    const engine = new Worker(new URL('./simulation/lab.worker.ts', import.meta.url), { type: 'module' })
    worker.current = engine
    let lastSaveAt = 0
    let saveTimer: number | undefined
    let loaded = !window.endenDesktop
    engine.onmessage = ({ data }: MessageEvent<LabUpdate | { type: 'snapshot'; lab: import('./simulation/lab.ts').Lab }>) => {
      if ('lab' in data) {
        void window.endenDesktop?.save(data.lab)
        return
      }
      pending.current = Math.max(0, pending.current - 1)
      setLab((previous) => ({ ...data, world: applyUpdate(data, previous?.world) }))
      if (window.endenDesktop && loaded) {
        if (saveTimer !== undefined) window.clearTimeout(saveTimer)
        const remaining = Math.max(0, 5000 - (Date.now() - lastSaveAt))
        saveTimer = window.setTimeout(() => {
          lastSaveAt = Date.now()
          engine.postMessage({ type: 'snapshot' })
        }, remaining)
      }
    }
    if (window.endenDesktop) {
      void window.endenDesktop.load().then((saved) => {
        if (saved && !cancelled) {
          pending.current++
          engine.postMessage({ type: 'restore', lab: saved })
        }
      }).catch(() => {}).finally(() => { loaded = true })
    }
    engine.onerror = () => { setRunning(false); setLoadError(true) }
    return () => { cancelled = true; if (saveTimer !== undefined) window.clearTimeout(saveTimer); engine.terminate(); worker.current = null; pending.current = 0 }
  }, [])

  useEffect(() => {
    if (!running) return
    const handle = window.setInterval(() => {
      if (pending.current === 0) dispatch({ type: 'advance', days: speed })
    }, simulationTickMs)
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

  const target = selected === null ? undefined : lab?.world.entities[selected]
  useEffect(() => {
    if (selected !== null && lab && !target) {
      setSelected(null)
      setInspectorOpen(false)
      setFollowing(false)
      setLineageRoot(null)
    }
  }, [selected, lab, target])
  useEffect(() => {
    if (!following || !target || target.died !== null) return
    setCamera((previous) => ({ ...previous, center: { x: target.x, y: target.y } }))
  }, [following, target])

  useEffect(() => {
    if (!lab || !inspectorOpen || lineageRoot === null || !target || target.died === null) return
    const descendant = nextLivingDescendant(lab.world.entities, target.id, lineageRoot)
    if (descendant) setSelected(descendant.id)
  }, [lab, inspectorOpen, lineageRoot, target])

  if (!lab) return <main className="planet-loading" role="status">{loadError ? 'No se pudo iniciar la simulación.' : 'Preparando el planeta…'}</main>
  const { world, reference, forkDay, release } = lab
  const initialView = world.scenario === 'primordial' ? primordialCamera : fitCamera
  const notice = release?.species === selectedSpecies
    ? release.count > 0 ? 'Se introdujeron ' + release.count + ' individuos.' : 'El ecosistema alcanzó la capacidad de este grupo.'
    : ''

  function advance(days: number) {
    setRunning(false)
    dispatch({ type: 'advance', days })
  }

  function focus(entity: Entity) {
    setAutoRotate(false)
    setCamera({ center: { x: entity.x, y: entity.y }, scale: Math.max(12, camera.scale) })
  }

  function inspect(id: number, center = false) {
    setSelected(id)
    setFollowing(false)
    setAutoRotate(false)
    setLineageRoot(null)
    setInspectorOpen(true)
    setDialog(null)
    const entity = world.entities[id]
    if (center && entity && (entity.died === null || world.corpses[id])) focus(entity)
  }

  function closeInspector() {
    setInspectorOpen(false)
    setFollowing(false)
    setLineageRoot(null)
  }

  function openInspector() {
    if (inspectorOpen) {
      closeInspector()
      return
    }
    const id = selected ?? initialSelection(world)
    if (id !== null) inspect(id, true)
  }

  function reset(seed: number, scenario: Scenario) {
    dispatch({ type: 'reset', seed, scenario })
    setRunning(false)
    setSpeed(1)
    setCamera({ ...(scenario === 'primordial' ? primordialCamera : fitCamera) })
    setSelected(null)
    setFollowing(false)
    setLineageRoot(null)
    setAutoRotate(!window.matchMedia('(prefers-reduced-motion: reduce)').matches)
    setSelectedSpecies(scenario === 'primordial' ? 'blob' : scenario === 'evolution' ? 'crawler' : 'deer')
    setInspectorOpen(false)
    setDialog(null)
  }

  return (
    <div className="app-shell globe-shell">
      <header className="site-header">
        <div className="header-wrap">
          <button className="brand" onClick={() => { setFollowing(false); setAutoRotate(false); setCamera(initialView) }} aria-label="Enden, volver a la órbita">
            <span className="brand-icon"><Sprout size={23} strokeWidth={1.75} /></span>
            <span>enden<span className="brand-period">.</span></span>
          </button>
          <nav className="main-nav" aria-label="Ventanas del laboratorio">
            <button aria-pressed={inspectorOpen} onClick={openInspector}><Crosshair size={16} /><span>Organismos</span></button>
            <button onClick={() => setDialog('populations')}><ChartNoAxesCombined size={16} /><span>Poblaciones</span></button>
            <button onClick={() => setDialog('journal')}><BookOpen size={16} /><span>Bitácora</span></button>
          </nav>
          <div className="header-tools">
            <button className={'button secondary' + (reference ? ' comparing' : '')} onClick={() => setDialog('experiment')}><GitFork size={17} /><span>Comparar</span></button>
            <button className="button secondary" onClick={() => setDialog('environment')}><SlidersHorizontal size={17} /><span>Entorno</span></button>
            <button className="icon-button guide-button" aria-label="Abrir guía de campo" title="Guía de campo" onClick={() => setDialog('guide')}><CircleHelp size={20} /></button>
          </div>
        </div>
      </header>

      <main className="globe-workspace">
        <EcosystemMap key={world.scenario + String(world.seed)} world={world} selected={selected} onSelect={(id) => inspect(id)} camera={camera}
          autoRotate={autoRotate} onAutoRotate={() => { setFollowing(false); setAutoRotate((value) => !value) }}
          onCamera={(next) => { setFollowing(false); setAutoRotate(false); setCamera(next) }} />
        {loadError && <div className="planet-error" role="alert">La simulación se detuvo. Recarga la pestaña para reiniciarla.</div>}
        {inspectorOpen && (
          <div className="floating-inspector">
            <Inspector world={world} selected={selected} onSelect={(id) => inspect(id)} onFocus={focus}
              onClose={closeInspector} following={following} followingLineage={lineageRoot !== null}
              onFollowLineage={(entity) => setLineageRoot((root) => root === null ? entity.id : null)}
              onAnatomy={() => { setRunning(false); setDialog('anatomy') }}
              onFollow={(entity) => { focus(entity); setFollowing((value) => !value) }}
              onEdit={(id, strand, locus, value) => dispatch({ type: 'allele', id, strand, locus, value })} />
          </div>
        )}
        <div className="globe-timeline">
          <Timeline day={world.day} running={running} speed={speed} toggle={() => setRunning((value) => !value)}
            changeSpeed={setSpeed} step={() => advance(1)} nextSeason={() => { setRunning(false); dispatch({ type: 'nextSeason' }) }} />
        </div>
      </main>

      {dialog && <Modal title={dialogTitles[dialog]} wide={dialog === 'populations' || dialog === 'journal' || dialog === 'anatomy'} onClose={() => setDialog(null)}>
        {dialog === 'populations' && <Populations world={world} selectedSpecies={selectedSpecies} notice={notice} inspect={(id) => inspect(id, true)}
          onSpecies={setSelectedSpecies} introduce={(id, zone, count) => dispatch({ type: 'introduce', species: id, zone, count })} />}
        {dialog === 'journal' && <Journal world={world} inspect={(id) => inspect(id, true)} />}
        {dialog === 'environment' && <Environment world={world} apply={(zone, climate, mutation, bodyMutation) => dispatch({ type: 'environment', zone, climate, mutation, bodyMutation })}
          connect={(open) => dispatch({ type: 'connect', open })} />}
        {dialog === 'experiment' && <Experiment world={world} reference={reference} forkDay={forkDay}
          onFork={() => { setRunning(false); dispatch({ type: 'fork' }) }} onDiscard={() => dispatch({ type: 'discard' })}
          onAdvance={() => advance(10)} onEnvironment={() => setDialog('environment')} />}
        {dialog === 'guide' && <Guide scenario={world.scenario} reset={() => setDialog('reset')} />}
        {dialog === 'reset' && <Restart seed={world.seed} scenario={world.scenario} onReset={reset} />}
        {dialog === 'anatomy' && target && hasAnatomy(target) && <AnatomyViewer key={target.id} world={world} animal={target} />}
      </Modal>}
    </div>
  )
}
