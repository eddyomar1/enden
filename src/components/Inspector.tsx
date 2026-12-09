import { initialVitals, maxHealth, senses, stats } from '../simulation/vitals.ts'
import { ArrowDownRight, Bone, ChevronLeft, ChevronRight, Crosshair, Dna, Focus, GitFork, Pencil, Sprout, LocateFixed, X } from 'lucide-react'
import { useMemo, useState } from 'react'
import type { FormEvent } from 'react'
import { habitatLabels, isApex, isBasal, scenarioSpecies, species } from '../simulation/species.ts'
import { ageOf, compoundOf, digestiveActivity, displayName, entityLabel, gene, isBlob, mobility, offspringDispersalKm, plantReproductionBoost, sexLabels } from '../simulation/world.ts'
import type { Animal, BlobAnimal, Entity, World } from '../simulation/world.ts'
import { isGuardingGestation } from '../simulation/world.ts'
import { blobRegion, blobTraits, breedingCosts, corpseMeals, elements, isOpenBlobAllele, maxTolerance, musclePointsPerAllele, peacefulCompatibility } from '../simulation/blob.ts'
import type { ElementId } from '../simulation/blob.ts'
import { attachmentDays, biteTraits, fallbackNestFraction, feedingDays, isBite } from '../simulation/bite.ts'
import { compatibilityAt, geneticDistance, isolationDistance, phenotype } from '../simulation/evolution.ts'
import { distanceKm } from '../simulation/geography.ts'
import { adultSize, formatLength, formatMass, individualSize } from '../simulation/scale.ts'
import { coldTolerance, polarColdDamage } from '../simulation/polar.ts'
import { depthAt, PRIMORDIAL_RADIUS_KM, zones } from '../simulation/terrain.ts'
import { Portrait } from './Portrait.tsx'
import { hasAnatomy } from '../simulation/anatomy.ts'

type Props = {
  world: World
  selected: number | null
  onSelect: (id: number) => void
  onFocus: (entity: Entity) => void
  onFollow: (entity: Entity) => void
  onClose: () => void
  onAnatomy: () => void
  following: boolean
  followingLineage: boolean
  onFollowLineage: (entity: Entity) => void
  onEdit: (id: number, strand: 0 | 1, locus: number, value: number) => void
}

export function percent(value: number) {
  return Math.round(value * 100) + ' %'
}

const pointFormat = new Intl.NumberFormat('es-ES', { maximumFractionDigits: 2 })

function Meter({ label, value, color, reading }: { label: string; value: number; color?: string; reading?: string }) {
  return (
    <div className="meter">
      <div><span>{label}</span><strong>{reading ?? percent(value)}</strong></div>
      <div className="meter-track"><i style={{ width: percent(value), backgroundColor: color }} /></div>
    </div>
  )
}

function VitalProfile({ world, entity }: { world: World; entity: Entity }) {
  const inherited = stats(entity)
  const state = entity.vitals ?? initialVitals(entity)
  const age = ageOf(world, entity)
  const larva = isBite(entity) && entity.bite.stage === 'larva'
  const stage = larva ? 'Larva' : isBite(entity) || age >= species[entity.species].maturity ? 'Adulto' : 'Juvenil'
  const speed = entity.kind === 'fauna' ? species[entity.species].movement.kmPerHour * inherited.speed : 0
  const capacity = isBlob(entity) ? blobTraits(entity).capacity : 100 * inherited.stamina
  const sensory = senses(entity, isBite(entity) ? 6 : isBlob(entity) ? 4.5 : 2)
  const number = new Intl.NumberFormat('es-ES', { maximumFractionDigits: 2 })
  const rows = [
    ['Físicos', 'Salud máxima', `${number.format(maxHealth(entity))} PV`, true],
    ['', 'Velocidad máxima de referencia', `${number.format(speed)} km/h`, true],
    ['', 'Reserva máxima de energía', `${number.format(capacity)} puntos`, true],
    ['', 'Escala corporal', `×${number.format(inherited.size)}`, true],
    ['Sentidos', 'Visión de referencia', `${number.format(sensory.vision)} km · ${number.format(sensory.angle)}°`, true],
    ['', 'Sensibilidad a vibraciones', `${number.format(sensory.hearing)} km`, true],
    ['', 'Sensibilidad química', `${number.format(sensory.smell)} km`, true],
    ['Estado', 'Salud actual', `${number.format(entity.died === null ? state.health : 0)} PV`, false],
    ['', 'Hambre / sed', `${percent(state.hunger)} / ${percent(state.thirst)}`, false],
    ['', 'Energía actual', entity.kind === 'fauna' ? `${number.format(Math.max(0, entity.energy))} puntos` : `${number.format(entity.biomass * 100)} puntos de biomasa`, false],
    ['', 'Edad y etapa', `${age} días · ${stage}`, false],
    ['Conducta', 'Timidez', `×${number.format(inherited.timidity)}`, true],
    ['', 'Agresividad / defensa', `×${number.format(inherited.aggression)}`, true],
    ['', 'Retraso de reacción', `${number.format(250 * inherited.reaction)} ms`, true],
    ['', 'Metabolismo', `×${number.format(inherited.metabolism)}`, true],
    ...(isBlob(entity) ? [
      ['', 'Intuición', `${number.format(3 + 9 * inherited.intuition * inherited.vision)} km de detección de Bites`, true] as const,
      ['', 'Crecimiento por nutrientes', `${number.format((blobTraits(entity).nutrientVolume - 1) * 100)} % de masa · ${(entity.nutrientDays ?? 0) % 15}/15 días en zona ${entity.nutrientZoneId ?? '—'}`, false] as const,
      ['', 'Impulso de mutación', `×${number.format(blobTraits(entity).mutationFactor)}`, false] as const,
    ] : []),
  ] as const
  return <details className="vital-profile">
    <summary>Características y herencia</summary>
    {entity.kind === 'flora' && <p className="field-hint">La flora es inmóvil. Sus rasgos sensoriales representan respuestas a luz, vibraciones y señales químicas. Su reserva actual se expresa como biomasa.</p>}
    <div className="vital-profile-scroll"><table>
      <thead><tr><th>Categoría</th><th>Característica</th><th>Valor</th><th>Heredable</th></tr></thead>
      <tbody>{rows.map(([group, name, value, inherited]) => <tr key={name}><td>{group}</td><th scope="row">{name}</th><td>{value}</td><td>{inherited ? 'Sí' : 'No'}</td></tr>)}</tbody>
    </table></div>
  </details>
}

function Traits({ world, entity, onSelect }: { world: World; entity: Entity; onSelect: Props['onSelect'] }) {
  const contact = entity.contact && world.entities[entity.contact.id] ? entity.contact : null
  const definition = species[entity.species]
  const average = adultSize[entity.species]
  const size = individualSize(world, entity)
  const travel = entity.kind === 'fauna' ? mobility(world, entity) : null
  const boost = entity.kind === 'flora' ? plantReproductionBoost(world, entity) : null
  const visit = entity.kind === 'flora' ? entity.lastFacilitation : null
  const visitor = visit && world.entities[visit.animalId]
  const distance = new Intl.NumberFormat('es-ES', { maximumFractionDigits: 2 })
  const marine = definition.habitat === 'sea'
  const form = entity.kind === 'fauna' && isBasal(entity.species) ? phenotype(entity) : null
  const diet = entity.kind === 'fauna' ? species[entity.species].diet : null
  const blob = isBlob(entity)
  const traits = blob ? blobTraits(entity) : null
  const bite = isBite(entity) ? entity.bite : null
  const development = isBite(entity) ? biteTraits(entity) : null
  const activity = bite?.stage === 'adult' ? bite.activity : undefined
  const coast = bite?.stage === 'adult' ? bite.coast : undefined
  const cold = bite?.stage === 'larva' ? 1 : blob || bite ? coldTolerance(size.massKg, blob) : null
  const coldDamage = cold === null ? 0 : polarColdDamage(entity, entity.died ?? world.day, cold)
  const corpse = world.corpses[entity.id]
  const owner = corpse?.reservedBy === undefined ? undefined : world.entities[corpse.reservedBy]
  const contactLabel = contact?.kind === 'hunt' ? 'Última presa'
    : contact?.kind === 'preyed' ? 'Depredador'
      : entity.kind === 'fauna' ? 'Último alimento' : 'Última mordida'
  return (
    <>
      <div className="meter-list">
        {entity.kind === 'fauna' ? (
          <>
            <Meter label="Energía" value={Math.max(0, entity.energy / (traits?.capacity ?? 100))}
              reading={traits || bite ? `${distance.format(Math.max(0, entity.energy))} / ${distance.format(traits?.capacity ?? 100)} puntos` : undefined} />
            {bite?.stage === 'larva' && development
              ? <Meter label="Desarrollo larvario" value={Math.min(1, ageOf(world, entity) / development.maturityDays)} />
              : <Meter label={definition.genes[2]} value={gene(entity, 2)} color="#92bd8c" />}
            {!marine && diet?.mode === 'herbivore' && <Meter label="Carga de compuesto" value={entity.load} color="#d1a466" />}
          </>
        ) : (
          <>
            <Meter label="Biomasa" value={entity.biomass} />
            <Meter label={entity.species === 'heather' ? 'Defensa activa' : definition.genes[2]} value={entity.species === 'heather' ? entity.defense : gene(entity, 2)} color="#92bd8c" />
            {marine ? <Meter label="Profundidad relativa" value={depthAt(entity.x, entity.y)} color="#87c8d4" />
              : <Meter label="Compuesto amargo" value={compoundOf(entity)} color="#d1a466" />}
          </>
        )}
      </div>
      <dl className="quick-facts">
        <div><dt>Edad</dt><dd>{ageOf(world, entity)} días</dd></div>
        {blob && entity.cryptobiosis && <div><dt>Estado</dt><dd>Criptobiosis · se activa al tocar nutrientes</dd></div>}
        <div><dt>Generación</dt><dd>{entity.generation}</dd></div>
        <div><dt>Reproducción</dt><dd>{entity.kind === 'fauna' && entity.sex !== 'asexual' ? 'Sexual' : 'Asexual'}</dd></div>
        {cold !== null && <div><dt>Tolerancia al frío</dt><dd>{bite?.stage === 'larva' ? 'Inmune en fase larvaria' : `${distance.format(cold * 100)} % menos daño`}
          {coldDamage > 0 && ` · ${distance.format(coldDamage)} puntos/día en esta ubicación`}</dd></div>}
        {bite && development && <>
          <div><dt>Duración larvaria</dt><dd>{development.maturityDays} días</dd></div>
          {bite.stage === 'larva' && entity.died === null && <div><dt>Metamorfosis en</dt><dd>{Math.max(0, development.maturityDays - ageOf(world, entity))} días</dd></div>}
          <div><dt>Distancia preferida de puesta</dt><dd>{distance.format(development.nestDistanceKm)} km de los Blobs{bite.stage === 'adult' && bite.nestSearchFailed && ` · alternativa desde ${distance.format(development.nestDistanceKm * fallbackNestFraction)} km`}</dd></div>
          <div><dt>Autonomía de vuelo adulta</dt><dd>{distance.format(development.flightHours)} h</dd></div>
          {bite.stage === 'adult' && <>
            <div><dt>Vuelo del último día</dt><dd>{distance.format(bite.flightHours)} h</dd></div>
            {entity.died === null && <div><dt>Actividad</dt><dd>{activity?.kind === 'attached'
              ? `Adherido · día ${world.day - activity.since} de ${attachmentDays}`
              : activity?.kind === 'feeding' ? `Comiendo · día ${world.day - activity.since} de ${feedingDays}`
                : coast?.until !== undefined ? `En el agua y vulnerable · hasta el día ${coast.until}`
                  : coast ? 'Vuela hacia la costa'
                    : bite.nest ? 'De camino a la puesta' : bite.fed ? 'Puede buscar pareja o un lugar de puesta' : 'Busca un Blob o su cadáver'}</dd></div>}
          </>}
        </>}
        {blob && traits && <div><dt>Coste reproductivo</dt><dd>{distance.format(traits.capacity * breedingCosts[entity.sex] / 100)} puntos de energía</dd></div>}
        {blob && entity.died === null && entity.gestation && <div><dt>Gestación</dt><dd>{entity.gestation.due - world.day} días hasta el parto · traslado al 50 %</dd></div>}
        {blob && entity.died === null && isGuardingGestation(world, entity) && <div><dt>Defensa durante la gestación</dt><dd>50 % de probabilidad de matar a un Bite al contacto</dd></div>}
        {blob && traits && <>
          <div><dt>Fuerza muscular</dt><dd>{distance.format(traits.musclePoints)} puntos</dd></div>
          <div><dt>Coste de traslado</dt><dd>{distance.format(traits.energyPerKm)} puntos/km</dd></div>
          <div><dt>Probabilidad de ataque</dt><dd>{distance.format(traits.attackChance * 100)} % por encuentro con un rival</dd></div>
          <div><dt>Daño de ataque</dt><dd>{distance.format(traits.attackDamage)} puntos</dd></div>
          <div><dt>Radio de territorio</dt><dd>{distance.format(traits.territoryKm)} km</dd></div>
          <div><dt>Distancia del lugar de reproducción</dt><dd>{entity.territoryCenter
            ? `${distance.format(distanceKm(entity, entity.territoryCenter, PRIMORDIAL_RADIUS_KM))} km · día ${entity.lastReproduced}`
            : 'Aún sin territorio'}</dd></div>
          <div><dt>Resistencia muscular</dt><dd>{distance.format(traits.resistance * 100)} % menos daño de elementos</dd></div>
          <div><dt>Contraataque a un Bite en vuelo</dt><dd>{distance.format(traits.biteCounterChance * 100)} % · {distance.format(traits.biteCounterDamage)} puntos de daño</dd></div>
          <div><dt>Probabilidad de esquivar a un Bite</dt><dd>{distance.format(traits.biteEscapeChance * 100)} % por intento</dd></div>
          <div><dt>Tamaño adicional por musculatura</dt><dd>+{distance.format(traits.sizeBonus * 100)} %</dd></div>
        </>}
        {corpse && <>
          {owner
            ? <div><dt>Cadáver reservado</dt><dd><button type="button" className="text-button" onClick={() => onSelect(owner.id)}>{displayName(world, owner)} · {entityLabel(owner)}</button></dd></div>
            : <div><dt>Cadáver disponible</dt><dd>{world.day === corpse.expires - 1 ? '1 día' : `${Math.max(0, corpse.expires - world.day)} días`}</dd></div>}
          <div><dt>Blobs que lo comieron</dt><dd>{corpse.eaters.length} / {corpseMeals}</dd></div>
        </>}
        {entity.kind === 'flora' && boost && (
          <>
            <div><dt>Fauna facilitadora</dt><dd>{world.scenario === 'evolution' ? (marine ? 'Nadadores' : 'Reptantes y axiales') : species[species[entity.species].facilitator].name}</dd></div>
            <div><dt>Impulso reproductivo</dt><dd>{boost.days > 0
              ? `×${boost.multiplier} · ${boost.days} ${boost.days === 1 ? 'día' : 'días'}` : 'Inactivo'}</dd></div>
          </>
        )}
        <div><dt>{form ? 'Masa ancestral de referencia' : 'Masa adulta de referencia'}</dt><dd>{formatMass(average.massKg)}</dd></div>
        <div><dt>Masa estimada</dt><dd>{formatMass(size.massKg)}</dd></div>
        <div><dt>{form ? 'Longitud ancestral de referencia' : 'Tamaño adulto promedio'}</dt><dd>{formatLength(average.lengthM)}</dd></div>
        <div><dt>Tamaño estimado</dt><dd>{formatLength(size.lengthM)}</dd></div>
        {form && (
          <>
            <div><dt>Dieta heredada</dt><dd>{form.diet === 'hunter' ? 'Cazadora' : form.diet === 'omnivore' ? 'Omnívora' : 'Pastoreadora'}</dd></div>
            <div><dt>Exploración</dt><dd>{form.roaming === 'explorer' ? 'Explorador' : 'Residente'}</dd></div>
            <div><dt>Apéndices</dt><dd>{form.appendages} {form.appendages === 1 ? 'par' : 'pares'} de {marine ? 'aletas' : 'patas'}</dd></div>
            <div><dt>Patrón del lomo</dt><dd>{form.markings} {form.markings === 1 ? 'banda' : 'bandas'}</dd></div>
          </>
        )}
        {entity.kind === 'fauna' && travel ? (
          <>
            <div><dt>Ritmo en movimiento</dt><dd>{distance.format(travel.kmPerHour)} km/h</dd></div>
            <div><dt>Alcance diario estimado</dt><dd>{distance.format(travel.kmPerDay)} km</dd></div>
            <div><dt>Último día simulado</dt><dd>{distance.format(entity.traveledTodayKm)} km</dd></div>
            {blob && <div><dt>Deriva pasiva</dt><dd>{distance.format(entity.driftedTodayKm ?? 0)} km</dd></div>}
            <div><dt>Recorrido registrado</dt><dd>{distance.format(entity.traveledTotalKm)} km</dd></div>
          </>
        ) : entity.kind === 'flora' && <div><dt>Alcance habitual de dispersión</dt><dd>{distance.format(offspringDispersalKm(entity))} km</dd></div>}
      </dl>
      {!form && diet && diet.mode !== 'absorption' && (marine || diet.mode === 'carnivore') && (
        <p className="diet-summary">
          <strong>{diet.mode === 'carnivore' ? 'Presas' : 'Planta preferida'}</strong>
          {diet.mode === 'carnivore' ? diet.prey.map((id) => species[id].name).join(' · ') : species[diet.preferred].name}
        </p>
      )}
      {contact ? (
        <button className="contact-card" onClick={() => onSelect(contact.id)}>
          <span>
            <small>{contactLabel} · día {contact.day}</small>
            <strong>{displayName(world, world.entities[contact.id])}</strong>
            {contact.kind === 'grazing' && <small>{entity.kind === 'fauna'
              ? (marine ? '' : 'Dosis ' + percent(contact.dose) + ' · ') + 'digestión actual ' + percent(digestiveActivity(entity))
              : 'Biomasa consumida · ' + percent(contact.amount)}</small>}
          </span>
          <ArrowDownRight size={17} />
        </button>
      ) : !blob && <p className="small-empty">Todavía no se registran interacciones.</p>}
      {visit && visitor && (
        <button className="contact-card" onClick={() => onSelect(visitor.id)}>
          <span>
            <small>Última visita facilitadora · día {visit.day}</small>
            <strong>{displayName(world, visitor)} · {entityLabel(visitor)}</strong>
          </span>
          <ArrowDownRight size={17} />
        </button>
      )}
    </>
  )
}

function organismRole(entity: Entity) {
  const environment = species[entity.species].habitat
  if (isBlob(entity)) return 'Fauna primordial'
  if (isBite(entity)) return entity.bite.stage === 'larva' ? 'Larva acuática' : 'Depredador volador'
  if (entity.kind === 'flora') return environment === 'sea' ? 'Flora marina' : 'Flora terrestre'
  if (isBasal(entity.species)) return environment === 'sea' ? 'Fauna marina' : 'Fauna terrestre'
  const diet = species[entity.species].diet
  if (diet.mode === 'herbivore') return environment === 'sea' ? 'Herbívoro marino' : 'Herbívoro terrestre'
  return isApex(entity.species) ? 'Depredador ápice' : 'Carnívoro'
}

function Tolerances({ animal, world, onSelect }: { animal: BlobAnimal; world: World; onSelect: Props['onSelect'] }) {
  const format = new Intl.NumberFormat('es-ES', { maximumFractionDigits: 2 })
  const encounter = animal.lastEncounter
  const other = encounter && world.entities[encounter.other]
  return (
    <div className="tolerance-readings">
      <p className="field-hint">Cada día adicional con un elemento suma 0,25 puntos. Una tolerancia de {maxTolerance} evita todo el daño.</p>
      <dl>
        {(Object.keys(elements) as ElementId[]).map((id) => {
          const entry = animal.physiology.tolerances[id]
          return (
            <div key={id}>
              <dt><i className="legend-dot" style={{ backgroundColor: elements[id].color }} />{elements[id].name}</dt>
              <dd>{entry ? <><strong>{format.format(entry.value)} / {maxTolerance}</strong>
                <small>{entry.days ? `${entry.days} ${entry.days === 1 ? 'día' : 'días'} de contacto · último daño ${format.format(entry.lastDamage)}` : animal.parents ? 'Heredada · sin contacto propio' : 'Tolerancia inicial'}</small></> : id === 'bit' ? '50 / 100 · tolerancia inicial' : 'Sin contacto'}</dd>
            </div>
          )
        })}
      </dl>
      {encounter && other ? (
        <button className="contact-card" onClick={() => onSelect(other.id)}>
          <span>
            <small>Encuentro entre Blobs · día {encounter.day}</small>
            <strong>{entityLabel(other)} · {format.format(encounter.compatibility)} % compatible</strong>
            <small>{encounter.compatibility > peacefulCompatibility
              ? `Tolerancia ${maxTolerance} / ${maxTolerance} · Contacto inocuo`
              : `Daño por contacto · ${format.format(encounter.damage - encounter.attackReceived)} puntos`}</small>
            {encounter.attackReceived > 0 && <small>Ataque recibido · {format.format(encounter.attackReceived)} puntos</small>}
            {encounter.attackDealt > 0 && <small>Ataque realizado · {format.format(encounter.attackDealt)} puntos</small>}
          </span><ArrowDownRight size={17} />
        </button>
      ) : <p className="field-hint">Todavía no se registran encuentros con otros Blobs.</p>}
    </div>
  )
}

function muscleAllele(entity: Entity, locus: number) {
  return entity.species === 'blob' && locus === 4
}

function formatAllele(entity: Entity, locus: number, value: number) {
  return muscleAllele(entity, locus) ? pointFormat.format(value * musclePointsPerAllele) + ' puntos' : percent(value)
}

function AlleleEditor({ entity, locus, save }: { entity: Entity; locus: number; save: Props['onEdit'] }) {
  const [strand, setStrand] = useState<0 | 1>(0)
  const units = muscleAllele(entity, locus) ? musclePointsPerAllele : 1
  const [draft, setDraft] = useState(entity.genome[0][locus] * units)

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    save(entity.id, strand, locus, draft / units)
  }

  return (
    <form className="allele-editor" onSubmit={submit}>
      <label className="field"><span>Cromosoma</span>
        <select value={strand} onChange={(event) => {
          const next = event.target.value === '1' ? 1 : 0
          setStrand(next)
          setDraft(entity.genome[next][locus] * units)
        }}><option value="0">A</option><option value="1">B</option></select>
      </label>
      <label className="field"><span>Valor del alelo{Number.isFinite(draft) ? ` · ${formatAllele(entity, locus, draft / units)}` : ''}</span>
        {isOpenBlobAllele(entity.species, locus)
          ? <input type="number" min="0" step="any" required value={Number.isNaN(draft) ? '' : draft} onChange={(event) => setDraft(event.target.valueAsNumber)} />
          : <input type="range" min="0" max="1" step="0.01" value={draft} onChange={(event) => setDraft(Number(event.target.value))} />}
      </label>
      <button type="submit" className="quiet-button" disabled={entity.genome[strand][locus] * units === draft}>Aplicar alelo</button>
    </form>
  )
}

function GeneticComparison({ world, animal }: { world: World; animal: Animal }) {
  const [otherId, setOtherId] = useState('')
  const candidates = useMemo(() => {
    const ids = new Set([...world.active, ...(animal.parents ?? [])])
    for (const group of Object.values(world.lineages)) {
      if (group.specimen !== null) ids.add(group.specimen)
    }
    return Array.from(ids, (id) => world.entities[id]).filter((entry): entry is Animal =>
      entry.id !== animal.id && entry.kind === 'fauna' && isBasal(entry.species))
  }, [world.active, world.entities, world.lineages, animal.id, animal.parents])
  const other = otherId ? world.entities[Number(otherId)] : undefined
  const distance = other?.kind === 'fauna' ? geneticDistance(animal, other) : null
  return (
    <section className="genetic-comparison" aria-label="Comparación genética">
      <label className="field"><span>Comparar genoma con</span>
        <select value={otherId} onChange={(event) => setOtherId(event.target.value)}>
          <option value="">Elige un organismo</option>
          {other?.kind === 'fauna' && !candidates.some((entry) => entry.id === other.id) && (
            <option value={other.id}>{entityLabel(other)} · {displayName(world, other)}</option>
          )}
          {candidates.map((entry) => <option value={entry.id} key={entry.id}>
            {entityLabel(entry)} · {displayName(world, entry)} · {sexLabels[entry.sex]}{entry.died !== null ? ' · Sin vida' : ''}
          </option>)}
        </select>
      </label>
      {other?.kind === 'fauna' && (
        <>
          <Portrait entity={other} lengthM={individualSize(world, other).lengthM} />
          {distance === null ? <p className="field-hint">Estos organismos pertenecen a modelos ancestrales distintos.</p> : (
            <>
              <dl className="quick-facts">
                <div><dt>Distancia genética</dt><dd>{(distance * 100).toFixed(1)} %</dd></div>
                <div><dt>Compatibilidad genética</dt><dd>{percent(compatibilityAt(distance))}</dd></div>
              </dl>
              <p className="field-hint">{distance >= isolationDistance ? 'Aislamiento reproductivo.' : 'El cruce también requiere sexos opuestos, madurez, energía y proximidad.'} Umbral genético {percent(isolationDistance)}.</p>
            </>
          )}
        </>
      )}
    </section>
  )
}

function Genotype({ world, entity, onSelect, onEdit }: {
  world: World; entity: Entity; onSelect: Props['onSelect']; onEdit: Props['onEdit']
}) {
  const definition = species[entity.species]
  const [editing, setEditing] = useState<number | null>(null)
  return (
    <div className="genotype">
      {entity.kind === 'fauna' && isBasal(entity.species) && <GeneticComparison world={world} animal={entity} />}
      <div className="chromosome-key">
        <span><i /> Cromosoma A</span><span><i /> Cromosoma B</span>
      </div>
      {definition.genes.map((name, locus) => (
        <details className="gene" key={name}>
          <summary><span>{name}</span><strong>{formatAllele(entity, locus, gene(entity, locus))}</strong></summary>
          <p>{definition.descriptions[locus]}</p>
          {entity.kind === 'fauna' && entity.species === 'blob' && entity.growthMutations
            ?.filter((mutation) => mutation.locus === locus).map((mutation, index) => (
              <p className="field-hint" key={index}>Mutación heredable durante el crecimiento: +{muscleAllele(entity, locus)
                ? pointFormat.format(mutation.delta * musclePointsPerAllele) + ' puntos'
                : percent(mutation.delta)} · día {mutation.day}</p>
            ))}
          <div className="gene-alleles">
            {entity.genome.map((strand, index) => (
              <div key={index}>
                <span>{index === 0 ? 'A' : 'B'} · {formatAllele(entity, locus, strand[locus])}</span>
                {entity.mutations[index].includes(locus) && <span className="mutation-label">Mutó al nacer</span>}
                {entity.edits[index].includes(locus) && <span className="mutation-label">Editado en el laboratorio</span>}
              </div>
            ))}
          </div>
          {entity.died === null && (editing === locus ? (
            <AlleleEditor entity={entity} locus={locus} save={(id, strand, position, value) => {
              onEdit(id, strand, position, value)
              setEditing(null)
            }} />
          ) : <button className="text-button allele-edit-toggle" type="button" onClick={() => setEditing(locus)}><Pencil size={12} />Editar alelo</button>)}
        </details>
      ))}
      {entity.parents?.some((id) => world.entities[id]) && (
        <div className="gene-parents">
          {entity.parents.filter((id) => world.entities[id]).map((id, index) => (
            <button key={id} className="quiet-button" onClick={() => onSelect(id)}>
              {entity.parents?.length === 1 ? 'A y B' : index === 0 ? 'A' : 'B'} de {entityLabel(world.entities[id])}<ChevronRight size={13} />
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

function Genealogy({ world, entity, onSelect }: { world: World; entity: Entity; onSelect: Props['onSelect'] }) {
  const offspring = useMemo(
    () => Object.values(world.entities).filter((candidate) => candidate.parents?.includes(entity.id)),
    [world.entities, entity.id],
  )
  const parents = entity.parents?.flatMap((id) => world.entities[id] ? [world.entities[id]] : []) ?? []
  return (
    <div className="genealogy">
      <div className="subheading">{entity.kind === 'flora' ? 'Planta de origen' : parents.length === 1 ? 'Progenitor' : 'Progenitores'}</div>
      {parents.length ? (
        <div className="ancestor-row">
          {parents.map((parent, index) => (
            <button className="ancestor" key={parent.id} onClick={() => onSelect(parent.id)}>
              <span>{entity.kind === 'fauna' && parents.length === 2 && (index === 0 ? 'Madre · ' : 'Padre · ')}{entityLabel(parent)}</span>
              <small>{parent.died === null ? 'Con vida' : 'Sin vida'} · gen. {parent.generation}</small>
            </button>
          ))}
        </div>
      ) : <p className="small-empty">Individuo fundador del ecosistema.</p>}
      <div className="lineage-self"><i /><Dna size={14} /> {entityLabel(entity)} <i /></div>
      <div className="subheading">Descendientes <span>{offspring.length}</span></div>
      {offspring.length ? (
        <div className="offspring">
          {offspring.map((child) => <button className="quiet-button" key={child.id} onClick={() => onSelect(child.id)}>{entityLabel(child)}<ChevronRight size={12} /></button>)}
        </div>
      ) : <p className="small-empty">Aún no tiene descendencia directa.</p>}
    </div>
  )
}

export function Inspector({ world, selected, onSelect, onFocus, onFollow, onClose, onAnatomy, following, followingLineage, onFollowLineage, onEdit }: Props) {
  const [tab, setTab] = useState<'Rasgos' | 'Genoma' | 'Linaje' | 'Tolerancias'>('Rasgos')
  const entity = selected === null ? undefined : world.entities[selected]
  const corpse = entity && world.corpses[entity.id]
  const tabs = entity && isBlob(entity) ? ['Rasgos', 'Genoma', 'Linaje', 'Tolerancias'] as const : ['Rasgos', 'Genoma', 'Linaje'] as const
  const activeTab = tab === 'Tolerancias' && !tabs.some((item) => item === tab) ? 'Rasgos' : tab
  const bySpecies = useMemo(() => world.active.filter((id) => world.entities[id].species === entity?.species), [world.active, world.entities, entity?.species])
  const available = bySpecies.length ? bySpecies : world.active

  function cycle(delta: number) {
    if (!available.length) return
    const index = entity ? available.indexOf(entity.id) : -1
    onSelect(available[index < 0 ? (delta > 0 ? 0 : available.length - 1) : (index + delta + available.length) % available.length])
  }

  return (
    <aside className="panel inspector" aria-labelledby="inspector-title">
      <div className="inspector-top">
        <div className="panel-title"><Crosshair size={16} /><h2 id="inspector-title">Inspector</h2></div>
        <div className="inspector-nav">
          <button className="icon-button" aria-label="Cerrar inspector" title="Cerrar inspector" onClick={onClose}><X size={17} /></button>
          <button className="icon-button" aria-label="Organismo anterior" title="Organismo anterior" disabled={!available.length} onClick={() => cycle(-1)}><ChevronLeft size={17} /></button>
          <button className="icon-button" aria-label="Siguiente organismo" title="Siguiente organismo" disabled={!available.length} onClick={() => cycle(1)}><ChevronRight size={17} /></button>
        </div>
      </div>
      {entity ? (
        <>
          <div className={'specimen-visual ' + species[entity.species].habitat}>
            <Portrait entity={entity} lengthM={individualSize(world, entity).lengthM} />
            <span className="specimen-id">{entityLabel(entity)}</span>
            <span className={entity.died === null ? 'specimen-status alive' : 'specimen-status'}><i />{entity.died === null ? entity.kind === 'fauna' && entity.cryptobiosis ? 'Criptobiosis' : 'Con vida' : corpse ? 'Cadáver' : 'Sin vida'}</span>
          </div>
          <div className="specimen-title">
            <div>
              <h3>{displayName(world, entity)}</h3>
              <p>{organismRole(entity)} <span>·</span> {entity.kind === 'fauna' && <>{sexLabels[entity.sex]} <span>·</span> </>}{isBlob(entity) ? blobRegion(entity, world.day, world.seed) : zones[entity.zone].name}</p>
            </div>
            <div className="inspector-nav"><button className="icon-button" aria-label="Seguir organismo" title="Seguir organismo" aria-pressed={following} disabled={entity.died !== null} onClick={() => onFollow(entity)}><LocateFixed size={16} /></button><button className="icon-button frame-organism" aria-label="Localizar organismo en el mapa" title="Localizar organismo en el mapa" disabled={entity.died !== null && !corpse} onClick={() => onFocus(entity)}><Focus size={19} /></button></div>
          </div>
          <button type="button" className="quiet-button lineage-follow" aria-pressed={followingLineage} onClick={() => onFollowLineage(entity)}>
            <GitFork size={15} /> Seguir descendencia
          </button>
          {followingLineage && entity.died !== null && <p className="field-hint lineage-follow" role="status">No hay descendientes vivos por ahora.</p>}
          {hasAnatomy(entity) && <button className="button secondary anatomy-open" onClick={onAnatomy}><Bone size={16} /> Explorar anatomía</button>}
          <div className="inspector-tabs" aria-label="Detalles del organismo">
            {tabs.map((title) => (
              <button key={title} className={activeTab === title ? 'active' : ''} aria-pressed={activeTab === title} onClick={() => setTab(title)}>{title}</button>
            ))}
          </div>
          <div className="inspector-content">
            {activeTab === 'Rasgos' && <><Traits world={world} entity={entity} onSelect={onSelect} /><VitalProfile world={world} entity={entity} /></>}
            {activeTab === 'Genoma' && <Genotype key={entity.id} world={world} entity={entity} onSelect={onSelect} onEdit={onEdit} />}
            {activeTab === 'Linaje' && <Genealogy world={world} entity={entity} onSelect={onSelect} />}
            {activeTab === 'Tolerancias' && isBlob(entity) && <Tolerances animal={entity} world={world} onSelect={onSelect} />}
          </div>
          <label className="inspector-species">
            <span>Explorar especie</span>
            <select value={entity.species} onChange={(event) => {
              const match = world.active.find((id) => world.entities[id].species === event.target.value)
              if (match) onSelect(match)
            }}>
              {(['land', 'sea'] as const).map((habitat) => (
                <optgroup key={habitat} label={habitatLabels[habitat]}>
                  {scenarioSpecies[world.scenario].filter((id) => species[id].habitat === habitat).map((id) => (
                    <option key={id} value={id} disabled={id !== entity.species && !world.active.some((organism) => world.entities[organism].species === id)}>{species[id].name}</option>
                  ))}
                </optgroup>
              ))}
            </select>
          </label>
        </>
      ) : (
        <div className="empty-state"><Sprout size={23} /><p>Selecciona un organismo en el mapa o en Poblaciones.</p></div>
      )}
    </aside>
  )
}
