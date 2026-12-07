import {
  ArrowRight, CloudRain, FlaskConical, GitFork, RotateCcw, Route, SlidersHorizontal, Sprout, Sun, Waves, X,
} from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import type { FormEvent, ReactNode } from 'react'
import { scenarioSpecies, species } from '../simulation/species.ts'
import type { Scenario } from '../simulation/species.ts'
import { moistureAt, skeletalMutationFactor } from '../simulation/world.ts'
import { sexualBlobMutationMultiplier } from '../simulation/blob.ts'
import type { Climate, World } from '../simulation/world.ts'
import { zoneIds, zones } from '../simulation/terrain.ts'
import type { ZoneId } from '../simulation/terrain.ts'
import { percent } from './Inspector.tsx'

export function Modal({ title, wide, onClose, children }: { title: string; wide?: boolean; onClose: () => void; children: ReactNode }) {
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const element = dialog.current
    const previous = document.activeElement
    element?.showModal()
    return () => {
      element?.close()
      if (previous instanceof HTMLElement && previous.isConnected) previous.focus()
    }
  }, [])
  return (
    <dialog ref={dialog} className={wide ? "lab-dialog wide" : "lab-dialog"} aria-labelledby="dialog-title" onCancel={(event) => {
      event.preventDefault()
      onClose()
    }} onClick={(event) => { if (event.target === dialog.current) onClose() }}>
      <div className="dialog-body">
        <header className="dialog-heading">
          <h2 id="dialog-title">{title}</h2>
          <button type="button" className="icon-button" title="Cerrar" aria-label="Cerrar ventana" onClick={onClose}><X size={22} /></button>
        </header>
        {children}
      </div>
    </dialog>
  )
}

type EnvironmentProps = {
  world: World
  apply: (zone: ZoneId, climate: Climate, mutation: number, bodyMutation?: boolean) => void
  connect: (open: boolean) => void
}

export function Environment({ world, apply, connect }: EnvironmentProps) {
  const primordial = world.scenario === 'primordial'
  const [zone, setZone] = useState<ZoneId>(primordial ? 'ocean' : 'valley')
  const [draft, setDraft] = useState(world.climate[zone])
  const [mutation, setMutation] = useState(world.mutationRate)
  const [bodyMutation, setBodyMutation] = useState(world.bodyMutationEnabled)
  const [feedback, setFeedback] = useState('')
  const marine = zone === 'ocean'

  function pick(value: ZoneId) {
    setZone(value)
    setDraft(world.climate[value])
    setFeedback('')
  }

  function change(next: Climate) {
    setDraft(next)
    setFeedback('')
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    apply(zone, draft, mutation, primordial ? bodyMutation : undefined)
    setFeedback('Se aplicaron los parámetros en el día ' + world.day + '.')
  }

  return (
    <>
      {!primordial && <div className="zone-tabs segmented" aria-label="Zona del archipiélago">
        {zoneIds.map((id) => <button key={id} type="button" aria-pressed={zone === id} onClick={() => pick(id)}>{zones[id].name}</button>)}
      </div>}
      <form className="environment-form" onSubmit={submit}>
        {!marine && <label className="slider-field">
          <span><CloudRain size={17} /> Lluvia <strong>{draft.rain} %</strong></span>
          <input type="range" min="0" max="100" value={draft.rain} onChange={(event) => change({ ...draft, rain: Number(event.target.value) })} />
        </label>}
        <label className="slider-field">
          <span><Sun size={17} /> {marine ? 'Temperatura del agua' : 'Temperatura'} <strong>{draft.temperature} °C</strong></span>
          <input type="range" min="6" max="43" value={draft.temperature} onChange={(event) => change({ ...draft, temperature: Number(event.target.value) })} />
        </label>
        <div className="scenario-row">
          {!marine && <button className="quiet-button" type="button" onClick={() => change({ rain: 24, temperature: 31 })}>Preparar sequía <Sun size={14} /></button>}
          <button className="quiet-button" type="button" onClick={() => change({ rain: zones[zone].rain, temperature: zones[zone].temperature })}>Restaurar clima <RotateCcw size={13} /></button>
        </div>
        {marine ? (
          <p className="field-hint">{primordial ? 'La temperatura del agua afecta el gasto de energía de los Blobs.' : 'La temperatura del mar afecta el crecimiento de las plantas y el gasto de energía de los animales marinos.'}</p>
        ) : <p className="field-hint">Humedad actual en {zones[zone].name} · {percent(moistureAt(world, zone))}</p>}
        <label className="slider-field mutation-slider">
          <span><FlaskConical size={17} /> Mutación por alelo <strong>{Math.round(mutation * 1000) / 10} %</strong></span>
          <input aria-label="Mutación por alelo en todas las zonas" type="range" min="0" max="0.22" step="0.005" value={mutation}
            onChange={(event) => { setMutation(Number(event.target.value)); setFeedback('') }} />
        </label>
        <p className="field-hint">La tasa de mutación se aplica a los próximos nacimientos.{primordial
          && ` Los Blobs de reproducción sexual tienen un ${Math.round(mutation * sexualBlobMutationMultiplier * 1000) / 10} % de probabilidad por alelo.`}{world.scenario === 'evolution'
          && ` Los loci del esqueleto del Axial usan el ${percent(skeletalMutationFactor)} de esa tasa.`}</p>
        {primordial && <label className="field-hint">
          <input type="checkbox" checked={bodyMutation} onChange={(event) => { setBodyMutation(event.target.checked); setFeedback('') }} /> Permitir mutaciones anatómicas en los Blobs
        </label>}
        <div className="form-actions">
          <button type="submit" className="button primary"><SlidersHorizontal size={16} /> Aplicar cambios</button>
          {feedback && <span className="field-hint" role="status">{feedback}</span>}
        </div>
      </form>
      {!primordial && <div className="crossing-control">
        <Route size={20} />
        <div><strong>Paso del bajío</strong><small>Conecta Bruma con Junco para la fauna terrestre.</small></div>
        <button className="button secondary" type="button" aria-pressed={world.crossingOpen} onClick={() => connect(!world.crossingOpen)}>
          {world.crossingOpen ? 'Cerrar paso' : 'Abrir paso'}
        </button>
      </div>}
    </>
  )
}

type ExperimentProps = {
  world: World
  reference: Pick<World, 'history'> | null
  forkDay: number | null
  onFork: () => void
  onDiscard: () => void
  onAdvance: () => void
  onEnvironment: () => void
}

export function Experiment({ world, reference, forkDay, onFork, onDiscard, onAdvance, onEnvironment }: ExperimentProps) {
  if (!reference) return (
    <div className="fork-intro">
      <GitFork size={30} />
      <p>Crea una referencia en el día {world.day}. Las dos ramas conservarán el mismo punto de partida y avanzarán juntas. Los cambios de entorno y población se aplicarán a la rama experimental.</p>
      <button type="button" className="button primary" onClick={onFork}><GitFork size={17} /> Crear rama</button>
    </div>
  )

  const current = world.history.at(-1)!.all
  const baseline = reference.history.at(-1)!.all
  const traitLabel = (value: number, count: number) => count ? percent(value) : '—'
  return (
    <>
      <p className="dialog-intro">Ramas separadas en el día {forkDay}. Comparación en el día {world.day}.</p>
      <table className="comparison-table">
        <caption className="sr-only">Abundancia y rasgos en la referencia y el experimento</caption>
        <thead><tr><th scope="col">Especie</th><th scope="col">Referencia</th><th scope="col">Experimento</th></tr></thead>
        <tbody>
          {scenarioSpecies[world.scenario].map((id) => (
            <tr key={id}><th scope="row"><i className={'legend-dot ' + species[id].kind} style={{ background: species[id].color }} />{species[id].name}</th><td>{baseline[id].count}</td><td>{current[id].count}</td></tr>
          ))}
          {world.scenario === 'evolution' && (
            <tr><th scope="row">Grupos reproductivos registrados con población viva</th><td>{Object.keys(reference.history.at(-1)!.lineages).length}</td><td>{Object.keys(world.history.at(-1)!.lineages).length}</td></tr>
          )}
          {world.scenario === 'classic' && <tr><th scope="row">Tolerancia media del ciervo</th><td>{traitLabel(baseline.deer.trait, baseline.deer.count)}</td><td>{traitLabel(current.deer.trait, current.deer.count)}</td></tr>}
          {world.scenario !== 'primordial' && <tr><th scope="row">Compuesto medio del brezo</th><td>{traitLabel(baseline.heather.compound, baseline.heather.count)}</td><td>{traitLabel(current.heather.compound, current.heather.count)}</td></tr>}
        </tbody>
      </table>
      <div className="form-actions experiment-actions">
        <button className="button primary" onClick={onAdvance}>Avanzar 10 días <ArrowRight size={15} /></button>
        <button className="button secondary" onClick={onEnvironment}><SlidersHorizontal size={15} /> Editar entorno</button>
        <button className="text-button muted" onClick={onDiscard}>Descartar referencia</button>
      </div>
    </>
  )
}

export function Guide({ scenario, reset }: { scenario: Scenario; reset: () => void }) {
  return (
    <>
      <ol className="guide-steps">
        {scenario === 'primordial' ? <>
          <li><Sprout size={22} /><div><strong>Sigue las fuentes de alimento</strong><p>Los bancos de biofilm se contraen hasta agotarse. Cada cadáver que desaparece deja una zona de nutrientes 500 días después; las zonas que se tocan se fusionan. Usa la capa Elementos para localizarlas.</p></div></li>
          <li><Waves size={22} /><div><strong>Observa la metamorfosis</strong><p>En Poblaciones, abre Bit / Bite para seguir las larvas y los adultos. El inspector muestra cuánto falta para madurar o cuánto lleva el Bite adherido a un Blob.</p></div></li>
          <li><FlaskConical size={22} /><div><strong>Observa un Blob</strong><p>Abre Tolerancias para ver qué contactos le hacen daño y Explorar anatomía para mover su única articulación.</p></div></li>
        </> : <>
        <li><Sprout size={22} /><div><strong>Sigue un linaje</strong><p>En Genoma puedes comparar dos criaturas ancestrales o sus descendientes. En Poblaciones aparecen las especies separadas por incompatibilidad reproductiva.</p></div></li>
        <li><FlaskConical size={22} /><div><strong>Explora un esqueleto</strong><p>Abre un Axial de Nácar desde Poblaciones y elige Explorar anatomía. Gira el modelo, selecciona huesos y compara familiares a la misma escala.</p></div></li>
        <li><SlidersHorizontal size={22} /><div><strong>Cambia una condición</strong><p>En Entorno puedes ajustar la lluvia de una zona o abrir el paso entre islas. Usa la capa Química para ver dónde se concentra el compuesto del brezo.</p></div></li>
        </>}
        <li><GitFork size={22} /><div><strong>Compara dos futuros</strong><p>Crea una rama antes de intervenir. Acelera el tiempo y compara el experimento con la referencia en el mismo día.</p></div></li>
      </ol>
      <div className="guide-footer">
        <p>La partida vive en esta pestaña. Recargarla inicia un mundo nuevo.</p>
        <button className="button secondary" onClick={reset}><RotateCcw size={15} /> Nuevo mundo</button>
      </div>
    </>
  )
}

export function Restart({ seed, scenario, onReset }: { seed: number; scenario: Scenario; onReset: (seed: number, scenario: Scenario) => void }) {
  const [input, setInput] = useState(String(seed))
  const [mode, setMode] = useState<Scenario>(scenario)
  const [error, setError] = useState('')
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const value = Number(input)
    if (!input.trim() || !Number.isInteger(value) || value < 0 || value > 4294967295) {
      setError('Escribe un entero entre 0 y 4294967295.')
      return
    }
    onReset(value, mode)
  }

  return (
    <form className="reset-form" onSubmit={submit}>
      <p className="dialog-intro">Un mundo nuevo sustituye la partida y la referencia actuales. La misma semilla reproduce las condiciones iniciales.</p>
      <label className="field"><span>Escenario</span>
        <select value={mode} onChange={(event) => setMode(event.target.value as Scenario)}>
          <option value="primordial">Enden 1.5 · La Sopa</option>
          <option value="evolution">Orígenes · evolución desde criaturas simples</option>
          <option value="classic">Archipiélago clásico</option>
        </select>
      </label>
      <label className="field"><span>Semilla</span><input inputMode="numeric" value={input} onChange={(event) => { setInput(event.target.value); setError('') }} /></label>
      {error && <p className="field-hint error" role="alert">{error}</p>}
      <div className="form-actions">
        <button className="button primary" type="submit"><RotateCcw size={16} /> Crear mundo</button>
        <button className="button secondary" type="button" onClick={() => { setInput(String(crypto.getRandomValues(new Uint32Array(1))[0])); setError('') }}>Semilla aleatoria</button>
      </div>
    </form>
  )
}
