import { ArrowUpRight, Bone, BookOpen, CloudSun, FlaskConical, GitFork, HeartPulse, Leaf, UsersRound } from 'lucide-react'
import { useState } from 'react'
import type { EventKind, World } from '../simulation/world.ts'
import { zones } from '../simulation/terrain.ts'

const eventKinds = {
  ambiente: { icon: CloudSun, text: 'Entorno' },
  nacimiento: { icon: Leaf, text: 'Nacimiento' },
  muerte: { icon: HeartPulse, text: 'Muerte' },
  interacción: { icon: FlaskConical, text: 'Interacción' },
  población: { icon: UsersRound, text: 'Población' },
  especiación: { icon: GitFork, text: 'Especiación' },
  anatomía: { icon: Bone, text: 'Anatomía' },
}

export function Journal({ world, inspect }: { world: World; inspect: (id: number) => void }) {
  const [filter, setFilter] = useState<EventKind | 'all'>('all')
  const events = [...world.events, ...world.interventions]
    .filter((event) => filter === 'all' || event.kind === filter)
    .sort((first, second) => second.id - first.id)
  return (
    <section className="panel data-panel journal" aria-labelledby="journal-title">
      <div className="sub-panel-head">
        <div className="panel-title"><BookOpen size={18} /><h2 id="journal-title">{world.scenario === 'primordial' ? 'Registro del mundo primordial' : 'Registro del archipiélago'}</h2></div>
        <label className="field compact"><span>Eventos</span>
          <select aria-label="Filtrar eventos" value={filter} onChange={(event) => setFilter(event.target.value as typeof filter)}>
            <option value="all">Todos</option>
            {Object.entries(eventKinds).filter(([id]) => id !== 'anatomía' || world.scenario === 'primordial')
              .map(([id, kind]) => <option key={id} value={id}>{kind.text}</option>)}
          </select>
        </label>
      </div>
      {events.length ? (
        <ol className="event-list">
          {events.map((event) => {
            const { icon: Icon, text } = eventKinds[event.kind]
            return (
              <li key={event.id}>
                <span className="event-day">Día {String(event.day).padStart(3, '0')}</span>
                <i className={'event-icon ' + event.kind} aria-hidden="true"><Icon size={16} /></i>
                <div><strong>{event.text}</strong><small>{text}{event.zone ? ' · ' + zones[event.zone].name : ''}</small></div>
                {event.entity !== undefined && (
                  <button className="icon-button" title="Inspeccionar organismo" aria-label={'Inspeccionar organismo de este evento del día ' + event.day} onClick={() => inspect(event.entity!)}><ArrowUpRight size={17} /></button>
                )}
              </li>
            )
          })}
        </ol>
      ) : <p className="empty-state">Todavía no hay eventos de este tipo.</p>}
    </section>
  )
}
