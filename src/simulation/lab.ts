import { advanceWorld, createWorld, DAYS_PER_SEASON, DEFAULT_SEED, introduce, setAllele, setBodyMutation, setClimate, setCrossing, setMutationRate } from './world.ts'
import type { Climate, Entity, Sample, World } from './world.ts'
import type { Scenario, SpeciesId } from './species.ts'
import type { ZoneId } from './terrain.ts'

export type Lab = { world: World; reference: World | null; forkDay: number | null; release: { species: SpeciesId; count: number } | null }
export type Action =
  | { type: 'advance'; days: number }
  | { type: 'nextSeason' }
  | { type: 'environment'; zone: ZoneId; climate: Climate; mutation: number; bodyMutation?: boolean }
  | { type: 'connect'; open: boolean }
  | { type: 'allele'; id: number; strand: 0 | 1; locus: number; value: number }
  | { type: 'introduce'; species: SpeciesId; zone: ZoneId; count: number }
  | { type: 'fork' }
  | { type: 'discard' }
  | { type: 'reset'; seed: number; scenario: Scenario }
  | { type: 'restore'; lab: Lab }

export function reduce(lab: Lab, action: Action): Lab {
  const world = lab.world
  switch (action.type) {
    case 'advance':
    case 'nextSeason': {
      const days = action.type === 'advance' ? action.days : DAYS_PER_SEASON - world.day % DAYS_PER_SEASON
      return {
        ...lab, world: advanceWorld(world, days),
        reference: lab.reference ? advanceWorld(lab.reference, days) : null,
      }
    }
    case 'environment': {
      const next = setMutationRate(setClimate(world, action.zone, action.climate), action.mutation)
      return { ...lab, world: action.bodyMutation === undefined ? next : setBodyMutation(next, action.bodyMutation) }
    }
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
    case 'restore':
      return action.lab
    case 'reset':
      return { world: createWorld(action.seed, action.scenario), reference: null, forkDay: null, release: null }
  }
}

export function createLab(): Lab {
  return { world: createWorld(DEFAULT_SEED, 'primordial'), reference: null, forkDay: null, release: null }
}

export type LabUpdate = {
  world: Omit<World, 'entities' | 'history'>
  entities: Entity[]
  history: Sample[]
  oldest: number
  removed: number[]
  replace: boolean
  reference: { history: Sample[] } | null
  forkDay: number | null
  release: Lab['release']
}

export function updateFrom(lab: Lab, previous?: Lab): LabUpdate {
  const { entities, history, removedEntityIds = [], ...world } = lab.world
  const previousDay = previous?.world.day ?? -1
  const update = {
    world, entities: Object.values(entities).filter((entity) => previous?.world.entities[entity.id] !== entity),
    history: history.filter((sample) => sample.day >= previousDay),
    oldest: history[0].day, removed: previous ? [...removedEntityIds] : [], replace: !previous,
    reference: lab.reference ? { history: lab.reference.history.slice(-1) } : null,
    forkDay: lab.forkDay, release: lab.release,
  }
  // Pruned IDs are a one-update delta; retaining them would resend deletions on every tick.
  lab.world.removedEntityIds = []
  return update
}

export function applyUpdate(update: LabUpdate, previous: World | undefined): World {
  // Keep the large retained-entity dictionary in place; only changed and removed records
  // need work on the UI thread for each worker update.
  const entities = update.replace ? {} : previous?.entities ?? {}
  for (const id of update.removed ?? []) delete entities[id]
  for (const entity of update.entities) entities[entity.id] = entity
  const firstIncoming = update.history[0]?.day ?? Infinity
  const retained = update.replace ? [] : (previous?.history ?? [])
    .filter((sample) => sample.day >= update.oldest && sample.day < firstIncoming)
  return { ...update.world, entities, history: [...retained, ...update.history] }
}
