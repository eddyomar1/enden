import { detects, inheritVitals, initialVitals, injure, maxHealth, reactionFactor, senses, stats, updateVitals } from './vitals.ts'
import type { VitalBody, VitalGenes } from './vitals.ts'
import { isBasal, isFauna, scenarioSpecies, species, speciesIds } from './species.ts'
import type { Chromosome, FaunaId, FloraId, GrazingDiet, HuntingDiet, Scenario, SpeciesId } from './species.ts'
import { compatibilityAt, geneticDistance, localAdaptation, phenotype, reproductiveGroups } from './evolution.ts'
import type { EvolvedSpecies, PendingSplit } from './evolution.ts'
import { bearingTo, destinationAt, distanceKm, latitudeSeparationKm } from './geography.ts'
import { blobClash, blobPopulationLimit, blobTraits, breedingCosts, canAttack, clashDamage, corpseLifetime, corpseMeals, createPhysiology, elements, expose, inheritTolerance, initialPatchAt, isOpenBlobAllele, patchRadiusKm, patchStrength, primordialPatches, soupEndDay } from './blob.ts'
import type { BlobEncounter, BlobMode, Corpse, ElementId, Patch, Physiology } from './blob.ts'
import { ancestralBlobBody, blobBodyPerformance, bodyChangeLabels, crossBlobBodies, mutateBlobBody } from './blobBody.ts'
import { advanceNutrientCycle, createNutrientCycle, nutrientZoneRadius, nutrientZoneStrength, recordDecomposition, spendNutrients } from './nutrients.ts'
import type { NutrientCycle, NutrientZone } from './nutrients.ts'
import type { BlobBody, BodyChange, BodyPerformance } from './blobBody.ts'
import { sexualBlobMutationMultiplier } from './blob.ts'
import { advanceBites, biteMobility, isBite, isCoastalBite, seedBites, advanceBits } from './bite.ts'
import type { Bite, BiteState } from './bite.ts'
import { clamp, crossing, crossingY, depthAt, foundingRegion, onCrossing, onLand, PRIMORDIAL_RADIUS_KM, primordialTerrainHeight, SHORELINE, withinWorld, WORLD_HEIGHT, WORLD_WIDTH, zoneAt, zoneIds, zones } from './terrain.ts'
import type { Habitat, Point, ZoneId } from './terrain.ts'
import { coldTolerance, DAYS_PER_SEASON, polarColdDamage } from './polar.ts'
import { individualMassKg } from './scale.ts'
import { primordialInitialConditions } from './initialConditions.ts'

export const DEFAULT_SEED = 42061
export const SEASONS = ['Primavera', 'Verano', 'Otoño', 'Invierno'] as const
export { DAYS_PER_SEASON } from './polar.ts'
export const skeletalMutationFactor = 0.45

type Pair = [Chromosome, Chromosome]
type GrowthMutation = { locus: number; delta: number; day: number }
type Birth = VitalBody & {
  genome: Pair
  mutations: [number[], number[]]
  growthMutations?: GrowthMutation[]
  parents: [number] | [number, number] | null
  generation: number
  body?: BlobBody
  bodyChange?: BodyChange
  bodyPerformance?: BodyPerformance
}

type Contact =
  | { id: number; day: number; kind: 'grazing'; amount: number; dose: number }
  | { id: number; day: number; kind: 'hunt' | 'preyed' }

type Organism = Birth & Point & {
  id: number
  zone: ZoneId
  born: number
  died: number | null
  lastReproduced: number
  contact: Contact | null
  edits: [number[], number[]]
}

export type Animal = Organism & {
  kind: 'fauna'
  species: FaunaId
  energy: number
  load: number
  heading: number
  traveledTodayKm: number
  traveledTotalKm: number
  sex: BlobMode
  destination: 'valley' | 'island' | null
  lineage: string | null
  physiology?: Physiology
  nutrientDays?: number
  nutrientZoneId?: number
  nutrientGrowthCycles?: number
  driftedTodayKm?: number
  lastEncounter?: BlobEncounter
  territoryCenter?: Point
  gestation?: { due: number; father: number; offspring: Birth[] }
  guardingMother?: number
  cryptobiosis?: boolean
  cryptobiosisSince?: number
  cryptobiosisDays?: number
  bite?: BiteState
}

export type BlobAnimal = Animal & { species: 'blob'; physiology: Physiology }

export function isBlob(entity: Entity): entity is BlobAnimal {
  return entity.kind === 'fauna' && entity.species === 'blob' && entity.physiology !== undefined
}

export function isGuardingGestation(world: World, blob: BlobAnimal) {
  const mother = blob.guardingMother === undefined ? undefined : world.entities[blob.guardingMother]
  return blob.sex === 'male' && mother !== undefined && isBlob(mother) && mother.died === null
    && mother.gestation?.father === blob.id
}

export type Plant = Organism & {
  kind: 'flora'
  species: FloraId
  biomass: number
  defense: number
  lastFacilitation: { animalId: number; day: number } | null
}

export type Entity = Animal | Plant
export type Climate = { rain: number; temperature: number }
export type EventKind = 'ambiente' | 'nacimiento' | 'muerte' | 'interacción' | 'población' | 'especiación' | 'anatomía'
export type WorldEvent = { id: number; day: number; kind: EventKind; text: string; zone?: ZoneId; entity?: number }

export type Reading = { count: number; trait: number; compound: number }
export type Census = Record<SpeciesId, Reading>
export type Sample = { day: number; all: Census; zones: Record<ZoneId, Census>; lineages: Record<string, number> }

export type World = {
  /** Entity IDs pruned during the current worker update. */
  removedEntityIds?: number[]
  vitalRng?: number
  seed: number
  scenario: Scenario
  rng: number
  day: number
  nextId: number
  nextEvent: number
  entities: Record<number, Entity>
  corpses: Record<number, Corpse>
  nutrients: NutrientCycle
  active: number[]
  climate: Record<ZoneId, Climate>
  crossingOpen: boolean
  mutationRate: number
  bodyMutationEnabled: boolean
  nextBodyPart: number
  bodyRng: number
  events: WorldEvent[]
  interventions: WorldEvent[]
  history: Sample[]
  lineages: Record<string, EvolvedSpecies>
  nextLineage: number
  pendingSplits: PendingSplit[]
}

const capacity = { land: { fauna: 167, flora: 430 }, sea: { fauna: 148, flora: 340 } }
const landFaunaLimit = (island: string | null) => island === 'nacre' ? 56 : 78

function habitatCapacity(world: World, habitat: Habitat, kind: Entity['kind']) {
  return world.scenario === 'evolution' && habitat === 'land' && kind === 'fauna'
    ? landFaunaLimit('bruma') + landFaunaLimit('junco') + landFaunaLimit('nacre')
    : capacity[habitat][kind]
}
const EVENT_LIMIT = 220
const facilitationDays: Record<Habitat, number> = { land: 10, sea: 14 }
const facilitatedFertilityMultiplier = 2
export const sexLabels: Record<Animal['sex'], string> = { female: 'Hembra', male: 'Macho', asexual: 'Asexual' }

export function lineageName(lineage: EvolvedSpecies) {
  return lineage.parent === null ? species[lineage.root].name : 'Especie ' + lineage.id
}

export function displayName(world: World, entity: Entity) {
  if (isBite(entity)) return entity.bite.stage === 'larva' ? 'Bit' : 'Bite'
  const lineage = entity.kind === 'fauna' && entity.lineage ? world.lineages[entity.lineage] : undefined
  return lineage ? lineageName(lineage) : species[entity.species].name
}

export function gene(entity: Birth, position: number) {
  const inherited = 'species' in entity && entity.species === 'blob'
    ? (entity.growthMutations ?? []).filter((mutation) => mutation.locus === position)
      .reduce((total, mutation) => total + mutation.delta, 0)
    : 0
  return entity.genome[0][position] / 2 + entity.genome[1][position] / 2 + inherited
}

export function ageOf(world: World, entity: Entity) {
  const elapsed = (entity.died ?? world.day) - entity.born
  const dormantNow = entity.kind === 'fauna' && entity.cryptobiosisSince !== undefined
    ? Math.max(0, (entity.died ?? world.day) - entity.cryptobiosisSince) : 0
  return elapsed - (entity.kind === 'fauna' ? entity.cryptobiosisDays ?? 0 : 0) - dormantNow
}

export function seasonOf(day: number) {
  return SEASONS[Math.floor(day / DAYS_PER_SEASON) % SEASONS.length]
}

export function moistureAt(world: World, zone: ZoneId) {
  const { rain, temperature } = world.climate[zone]
  const season = Math.sin(world.day / 120 * Math.PI * 2 + 0.28) * 0.13
  return clamp(rain / 100 - Math.max(0, temperature - 21) * 0.018 - season, 0, 1)
}

export function compoundOf(plant: Plant) {
  if (plant.species !== 'heather') return 0
  return clamp(0.055 + gene(plant, 1) * 0.36 + plant.defense * 0.55, 0, 1)
}

export function digestiveActivity(animal: Animal) {
  if (species[animal.species].habitat === 'sea') return 0.74 + gene(animal, 2) * 0.26
  return 1 - animal.load * (0.69 - gene(animal, 2) * 0.30)
}

export function entityLabel(entity: Entity) {
  return (entity.kind === 'fauna' ? 'A' : 'P') + '-' + String(entity.id).padStart(3, '0')
}

export function random(world: World) {
  world.rng = (Math.imul(1664525, world.rng) + 1013904223) >>> 0
  return world.rng / 4294967296
}

function between(world: World, min: number, max: number) {
  return min + random(world) * (max - min)
}

export function mobility(world: World, animal: Animal) {
  if (animal.cryptobiosis) return { kmPerHour: 0, kmPerDay: 0 }
  if (animal.died !== null) return { kmPerHour: 0, kmPerDay: 0 }
  if (isBite(animal)) return biteMobility(animal, ageOf(world, animal), world.day)
  const definition = species[animal.species]
  const growth = Math.max(0.45, Math.min(1, ageOf(world, animal) / definition.maturity))
  const needs = animal.vitals?.thirst ?? 0
  const condition = clamp(animal.energy / 65, 0.28, 1) * (1 - Math.max(0, needs - 0.75) * 0.5)
  const traits = isBlob(animal) ? blobTraits(animal) : null
  const flexion = traits ? 0.75 + gene(animal, 3) * 0.5 : 1
  const onPrimordialLand = traits && world.scenario === 'primordial'
    && primordialTerrainHeight(animal.x, animal.y) > SHORELINE
  const movementFactor = traits ? traits.canFly ? traits.flightFactor
    : onPrimordialLand ? traits.canWalk ? traits.walkFactor : 0 : traits.swimFactor : 1
  const movementCost = traits ? traits.canFly ? traits.flightEnergyPerKm
    : onPrimordialLand ? traits.walkEnergyPerKm : traits.energyPerKm : 1
  const speed = definition.movement.kmPerHour * (0.65 + 0.7 * (traits?.tail ?? gene(animal, 1)))
    * stats(animal).speed * growth * condition * flexion * movementFactor * (traits?.volumeSpeedFactor ?? 1)
  const hours = definition.movement.hoursPerDay * (isBasal(animal.species) ? 0.65 + gene(animal, 7) * 0.9 : 1)
  const kmPerDay = traits
    ? Math.min(speed * hours, Math.max(0, animal.energy) / movementCost)
    : speed * hours
  const activity = animal.gestation ? 0.5 : 1
  return { kmPerHour: speed * activity, kmPerDay: kmPerDay * activity }
}

export function offspringDispersalKm(plant: Plant) {
  return 0.25 + gene(plant, 3) * (species[plant.species].habitat === 'sea' ? 3.6 : 1.7)
}

export function plantReproductionBoost(world: World, plant: Plant) {
  const visit = plant.lastFacilitation
  const days = visit && plant.died === null
    ? Math.max(0, visit.day + facilitationDays[species[plant.species].habitat] - world.day)
    : 0
  return { days, multiplier: days > 0 ? facilitatedFertilityMultiplier : 1 }
}

export function founderGenome(world: World, id: SpeciesId, settings?: {
  genomeBaseline?: readonly number[]; genomeVariation?: number; vitalGenes?: VitalGenes
}): Birth {
  const baseline = settings?.genomeBaseline ?? species[id].baseline
  const variation = settings?.genomeVariation ?? 0.25
  function strand(): Chromosome {
    return baseline.map((value) => clamp(value + between(world, -variation, variation), 0.02, 0.98))
  }
  return {
    genome: [strand(), strand()], mutations: [[], []], parents: null, generation: 1,
    ...(settings?.vitalGenes ? { vitalGenes: { ...settings.vitalGenes } } : {}),
    ...(id === 'blob' ? { body: ancestralBlobBody, bodyPerformance: blobBodyPerformance(ancestralBlobBody) } : {}),
  }
}

function mutateChromosome(world: World, chromosome: Chromosome, speciesId: SpeciesId, rate = world.mutationRate): [Chromosome, number[]] {
  const mutations: number[] = []
  const genes = chromosome.map((allele, index) => {
    const skeletal = index >= 10
    if (random(world) >= rate * (skeletal ? skeletalMutationFactor : 1)) return allele
    mutations.push(index)
    const variation = skeletal ? 0.16 : index >= 8 ? 0.18 : chromosome.length > 4 ? 0.32 : 0.24
    const mutated = allele + between(world, -variation, variation)
    return isOpenBlobAllele(speciesId, index) ? Math.max(0, mutated) : clamp(mutated, 0, 1)
  })
  return [genes, mutations]
}

function gamete(world: World, parent: Animal) {
  const origin = random(world) < 0.5 ? 0 : 1
  const length = parent.genome[origin].length
  const crossover = random(world) < 0.45 ? Math.floor(between(world, 1, length)) : length
  const chromosome = parent.genome[origin].map((allele, index) =>
    index < crossover ? allele : parent.genome[1 - origin][index])
  const rate = parent.species === 'blob'
    ? Math.min(1, world.mutationRate * sexualBlobMutationMultiplier * blobTraits(parent as BlobAnimal).mutationFactor)
    : world.mutationRate
  return mutateChromosome(world, chromosome, parent.species, rate)
}

function vitalRoll(world: World) {
  world.vitalRng = (Math.imul(world.vitalRng ?? (world.seed ^ 0x24b539), 1664525) + 1013904223) >>> 0
  return world.vitalRng / 4294967296
}

export function inheritFromPair(world: World, mother: Animal, father: Animal): Birth {
  const [firstStrand, firstMutations] = gamete(world, mother)
  const [secondStrand, secondMutations] = gamete(world, father)
  return {
    genome: [firstStrand, secondStrand],
    mutations: [firstMutations, secondMutations],
    parents: [mother.id, father.id],
    growthMutations: inheritGrowthMutations(world, mother, father),
    vitalGenes: inheritVitals(mother, father, Math.min(1, world.mutationRate
      * (isBlob(mother) ? blobTraits(mother).mutationFactor : 1)
      * (isBlob(father) ? blobTraits(father).mutationFactor : 1)), () => vitalRoll(world)),
    generation: Math.max(mother.generation, father.generation) + 1,
    ...inheritBlobBody(world, mother, father),
  }
}

export function inheritFromSingle(world: World, parent: Entity): Birth {
  const rate = Math.min(1, world.mutationRate * (isBlob(parent) ? blobTraits(parent).mutationFactor : 1))
  const [firstStrand, firstMutations] = mutateChromosome(world, parent.genome[0], parent.species, rate)
  const [secondStrand, secondMutations] = mutateChromosome(world, parent.genome[1], parent.species, rate)
  return {
    genome: [firstStrand, secondStrand],
    mutations: [firstMutations, secondMutations],
    parents: [parent.id],
    growthMutations: isBlob(parent) ? inheritGrowthMutations(world, parent) : undefined,
    vitalGenes: inheritVitals(parent, undefined, rate, () => vitalRoll(world)),
    generation: parent.generation + 1,
    ...inheritBlobBody(world, parent),
  }
}

function inheritGrowthMutations(world: World, ...parents: Animal[]) {
  return parents.flatMap((parent) => isBlob(parent) ? (parent.growthMutations ?? [])
    .filter(() => random(world) < 0.5)
    .map((mutation) => ({ ...mutation })) : [])
}

function inheritBlobBody(world: World, parent: Entity, father?: Animal): Pick<Birth, 'body' | 'bodyChange' | 'bodyPerformance'> {
  if (!isBlob(parent)) return {}
  const draw = () => {
    world.bodyRng = (Math.imul(1664525, world.bodyRng) + 1013904223) >>> 0
    return world.bodyRng / 4294967296
  }
  const maternal = parent.body ?? ancestralBlobBody
  const body = father ? crossBlobBodies(maternal, father.body ?? ancestralBlobBody, draw) : maternal
  const chance = Math.min(1, world.mutationRate * 0.6 * (father ? sexualBlobMutationMultiplier : 1)
    * blobTraits(parent).mutationFactor * (father && isBlob(father) ? blobTraits(father).mutationFactor : 1))
  if (!world.bodyMutationEnabled || chance === 0 || draw() >= chance) return { body, bodyPerformance: blobBodyPerformance(body) }
  const mutated = mutateBlobBody(body, draw, () => 'estructura-' + world.nextBodyPart++)
  return { body: mutated.body, bodyChange: mutated.change, bodyPerformance: blobBodyPerformance(mutated.body) }
}

function fromZones<T>(value: (zone: ZoneId) => T) {
  return Object.fromEntries(zoneIds.map((zone) => [zone, value(zone)])) as Record<ZoneId, T>
}

const marineSpawns = new Map<SpeciesId, Point[]>()

function suitableDepth(id: SpeciesId, depth: number) {
  const definition = species[id]
  if (definition.kind === 'fauna' || definition.habitat !== 'sea') return depth > 0 && depth <= 0.91
  return depth >= definition.depth.min && depth <= definition.depth.max
}

function marinePosition(world: World, id: SpeciesId): Point {
  let sites = marineSpawns.get(id)
  if (!sites) {
    sites = []
    for (let y = 6; y < WORLD_HEIGHT; y += 12) {
      for (let x = 6; x < WORLD_WIDTH; x += 12) {
        if (suitableDepth(id, depthAt(x, y))) sites.push({ x, y })
      }
    }
    marineSpawns.set(id, sites)
  }
  const site = sites[Math.floor(random(world) * sites.length)]
  const x = site.x + between(world, -5, 5)
  const y = site.y + between(world, -5, 5)
  return withinWorld(x, y) && suitableDepth(id, depthAt(x, y)) ? { x, y } : site
}

function positionIn(world: World, zone: ZoneId, id: SpeciesId): Point {
  if (zone === 'ocean') return marinePosition(world, id)
  const center = zones[zone]
  for (let attempt = 0; attempt < 80; attempt += 1) {
    const x = center.x + between(world, -center.spreadX, center.spreadX)
    const y = center.y + between(world, -center.spreadY, center.spreadY)
    if (withinWorld(x, y) && zoneAt(x, y) === zone) return { x, y }
  }
  return { x: center.x, y: center.y }
}

const foundingSites = new Map<SpeciesId, Point[]>()

function foundingPosition(world: World, id: SpeciesId) {
  let sites = foundingSites.get(id)
  if (!sites) {
    sites = []
    for (let radius = 1; radius <= foundingRegion.radiusKm - 1; radius += 1.5) {
      for (let angle = 0; angle < Math.PI * 2; angle += 0.11) {
        const point = destinationAt(foundingRegion, angle, radius)
        const suitable = species[id].habitat === 'land'
          ? zoneAt(point.x, point.y) === 'valley'
          : suitableDepth(id, depthAt(point.x, point.y))
        if (suitable) sites.push(point)
      }
    }
    foundingSites.set(id, sites)
  }
  return sites[Math.floor(random(world) * sites.length)]
}

export function addEntity(world: World, id: SpeciesId, point: Point, birth: Birth, age = 0) {
  const common: Organism = {
    ...birth, vitals: initialVitals(birth), x: point.x, y: point.y, id: world.nextId++, zone: world.scenario === 'primordial' ? 'ocean' : zoneAt(point.x, point.y),
    born: world.day - age, died: null, contact: null, lastReproduced: world.day, edits: [[], []],
  }
  const entity: Entity = isFauna(id)
    ? {
        ...common, kind: 'fauna', species: id, energy: (age ? between(world, 61, 95) : 72) * (id === 'blob' ? blobTraits(birth).capacity / 100 : stats(birth).stamina),
        load: 0, sex: random(world) < 0.5 ? 'female' : 'male',
        heading: between(world, 0, Math.PI * 2), destination: null, traveledTodayKm: 0, traveledTotalKm: 0,
        lineage: isBasal(id) ? id : null,
        ...(id === 'blob' ? { physiology: createPhysiology(world.seed, common.id, birth.parents === null) } : {}),
      }
    : { ...common, kind: 'flora', species: id, biomass: age ? between(world, 0.55, 1) : 0.22, defense: 0, lastFacilitation: null }
  world.entities[entity.id] = entity
  world.active.push(entity.id)
  return entity
}

export function log(world: World, kind: EventKind, message: string, zone?: ZoneId, entity?: number, manual = false) {
  const event = { id: world.nextEvent++, day: world.day, kind, text: message, zone, entity }
  if (kind === 'ambiente' || kind === 'especiación' || kind === 'anatomía' || manual) {
    world.interventions.push(event)
    return
  }
  world.events.push(event)
  if (world.events.length > EVENT_LIMIT) world.events.shift()
}

function census(): Census {
  return Object.fromEntries(speciesIds.map((id) => [id, { count: 0, trait: 0, compound: 0 }])) as Census
}

function recordSample(world: World) {
  const all = census()
  const byZone = fromZones(census)
  const lineages: Sample['lineages'] = {}
  for (const id of world.active) {
    const entity = world.entities[id]
    if (entity.kind === 'fauna' && entity.lineage) lineages[entity.lineage] = (lineages[entity.lineage] ?? 0) + 1
    const trait = gene(entity, species[entity.species].observedGene)
    const compound = entity.kind === 'fauna' ? entity.load : compoundOf(entity)
    for (const reading of [all[entity.species], byZone[entity.zone][entity.species]]) {
      reading.count++
      reading.trait += trait
      reading.compound += compound
    }
  }
  for (const group of [all, ...Object.values(byZone)]) {
    for (const reading of Object.values(group)) {
      if (reading.count === 0) continue
      reading.trait /= reading.count
      reading.compound /= reading.count
    }
  }
  if (world.history.at(-1)?.day === world.day) world.history.pop()
  world.history.push({ day: world.day, all, zones: byZone, lineages })
}

function colonyPosition(world: World, zone: 'valley' | 'island' | 'nacre', index: number) {
  const center = zone === 'valley' && index < 28 ? foundingRegion : zones[zone]
  for (let attempt = 0; attempt < 60; attempt++) {
    const point = destinationAt(center, between(world, 0, Math.PI * 2), between(world, 0, 15))
    if (zoneAt(point.x, point.y) === zone) return point
  }
  return zones[zone]
}

export function createWorld(seed = DEFAULT_SEED, scenario: Scenario = 'evolution'): World {
  const world: World = {
    removedEntityIds: [],
    seed, scenario, rng: seed >>> 0, day: 0, nextId: 1, nextEvent: 1, active: [], entities: {}, corpses: {}, nutrients: createNutrientCycle(),
    climate: fromZones((zone) => ({ rain: zones[zone].rain, temperature: zones[zone].temperature })),
    mutationRate: scenario === 'classic' ? 0.035 : 0.10, bodyMutationEnabled: true, nextBodyPart: 1,
    bodyRng: (seed ^ 0x61c88647) >>> 0,
    crossingOpen: false, events: [], interventions: [], history: [],
    lineages: {}, nextLineage: 1, pendingSplits: [],
  }
  if (scenario === 'primordial') {
    const foodPatches = primordialPatches.filter((patch) => !patch.refuge && elements[patch.element].food > 0 && patchStrength(patch, 0) > 0)
    const initialBlobs = primordialInitialConditions.blobs
    const founderCount = initialBlobs.count
    const femaleCount = Math.round(founderCount * initialBlobs.femaleShare)
    let foundingIndex = 0
    for (const sex of ['female', 'male'] as const) {
      for (let index = 0; index < (sex === 'female' ? femaleCount : founderCount - femaleCount); index++) {
        const patch = foodPatches[foundingIndex++ % foodPatches.length]
        const point = destinationAt(patch, between(world, 0, Math.PI * 2), between(world, 0.14, 1.65), PRIMORDIAL_RADIUS_KM)
        const age = initialBlobs.ageDays.min + Math.floor(random(world)
          * (initialBlobs.ageDays.max - initialBlobs.ageDays.min + 1))
        const founder = addEntity(world, 'blob', point, founderGenome(world, 'blob', {
          genomeBaseline: initialBlobs.genomeBaseline, genomeVariation: initialBlobs.genomeVariation,
          vitalGenes: initialBlobs.vitalGenes,
        }), age) as BlobAnimal
        founder.sex = sex
        founder.energy = between(world, initialBlobs.energyPercent.min, initialBlobs.energyPercent.max)
          * blobTraits(founder).capacity / 100
        founder.lastReproduced = -Math.floor(between(world, 8, 19))
      }
    }
    log(world, 'ambiente', `La Sopa y los bancos de biofilm recibieron ${founderCount} Blobs, repartidos entre hembras y machos.`)
    seedBites(world)
    recordSample(world)
    return world
  }
  const counts: Record<SpeciesId, number> = {
    blob: 0, bite: 0, crawler: 104, swimmer: 77, axial: 36,
    deer: 33, hare: 45, fox: 6, lynx: 4, heather: 145, fern: 140,
    surgeon: 44, turtle: 24, grouper: 8, shark: 4, eelgrass: 97, kelp: 78, seaflower: 65,
  }
  for (const id of scenarioSpecies[scenario]) {
    if (isBasal(id)) world.lineages[id] = { id, root: id, parent: null, day: 0, specimen: null }
    const founders: Animal[] = []
    for (let index = 0; index < counts[id]; index++) {
      const age = Math.floor(between(world, 12, isBasal(id) ? 31 : 53))
      const plantedOnJunco = scenario === 'evolution' && species[id].kind === 'flora'
        && species[id].habitat === 'land' && index < counts[id] * 0.42
      const plantedOnNacre = scenario === 'evolution' && species[id].kind === 'flora'
        && species[id].habitat === 'land' && index >= counts[id] * 0.86
      let point: Point
      if (id === 'crawler') point = colonyPosition(world, index < counts[id] / 2 ? 'valley' : 'island', index)
      else if (id === 'axial' || plantedOnNacre) point = colonyPosition(world, 'nacre', index)
      else if (plantedOnJunco) point = colonyPosition(world, 'island', index)
      else point = foundingPosition(world, id)
      const entity = addEntity(world, id, point, founderGenome(world, id), age)
      entity.lastReproduced = -Math.floor(between(world, 1, 35))
      if (entity.kind === 'fauna') founders.push(entity)
    }
    const last = founders.at(-1)
    if (last && founders.length > 1 && founders.every((animal) => animal.sex === last.sex)) {
      last.sex = last.sex === 'female' ? 'male' : 'female'
    }
  }
  const origin = scenario === 'evolution'
    ? 'Los reptantes parten de Bruma y Junco, los nadadores de la costa de Bruma y los axiales de Nácar.'
    : 'Las trece especies parten de la Costa de Bruma y sus aguas cercanas.'
  log(world, 'ambiente', origin, 'valley')
  recordSample(world)
  return world
}

function copyWorld(world: World): World {
  return {
    ...world,
    removedEntityIds: [],
    entities: { ...world.entities },
    corpses: { ...world.corpses },
    nutrients: { ...world.nutrients },
    lineages: { ...world.lineages },
    active: [...world.active],
    history: [...world.history],
    events: [...world.events],
    interventions: [...world.interventions],
  }
}

export function die(world: World, entity: Entity, cause: string) {
  entity.died = world.day
  if (isBlob(entity) || (isBite(entity) && entity.bite.stage === 'adult')) {
    world.corpses[entity.id] = { id: entity.id, expires: world.day + corpseLifetime, eaters: [] }
  }
  log(world, 'muerte', entityLabel(entity) + ' murió por ' + cause + '.', entity.zone, entity.id)
}

function conditionAt(world: World, zone: ZoneId) {
  if (zone !== 'ocean') return moistureAt(world, zone)
  const season = Math.sin(world.day / 120 * Math.PI * 2) * 2.2
  const deviation = Math.abs(world.climate.ocean.temperature + season - zones.ocean.temperature)
  return clamp(1 - deviation * 0.06, 0, 1)
}

function updatePlant(world: World, plant: Plant, condition: number) {
  const definition = species[plant.species]
  const growth = gene(plant, 0)
  const stress = definition.habitat === 'sea'
    ? Math.max(0, 0.54 - condition - gene(plant, 1) * 0.20)
    : Math.max(0, 0.30 - condition - (plant.species === 'fern' ? gene(plant, 1) * 0.085 : 0.05))
  const traits = stats(plant)
  const lightResponse = Math.sqrt(traits.vision * traits.angle)
  updateVitals(plant, condition * 0.16 * lightResponse, condition * 0.20)
  injure(plant, stress * 4 * stats(plant).metabolism)
  const cost = plant.species === 'heather' ? plant.defense * 0.025 : 0
  plant.biomass = clamp(
    plant.biomass + (0.025 + growth * 0.053) * condition * lightResponse * (1.52 - plant.biomass)
      + (condition > 0.29 ? 0.012 : 0) - stress * 0.22 * traits.metabolism - cost, 0, traits.stamina,
  )
  plant.defense *= 0.80
  if (plant.biomass < 0.027 || plant.vitals?.health === 0) die(world, plant, 'pérdida de biomasa')
  else if (ageOf(world, plant) > definition.lifespan + growth * 65) die(world, plant, 'vejez')
}

function sameIsland(first: Entity, second: Entity) {
  return zones[first.zone].island === zones[second.zone].island
}

function move(world: World, animal: Animal, heading: number, kilometers: number) {
  const marine = species[animal.species].habitat === 'sea'
  for (const fraction of [1, 0.5, 0.25]) {
    const traveled = kilometers * fraction
    for (const turn of [0, -0.62, 0.62, 1.33, -1.33, Math.PI]) {
      const angle = heading + turn
      const { x, y } = destinationAt(animal, angle, traveled)
      const zone = zoneAt(x, y)
      const midpoint = destinationAt(animal, angle, traveled / 2)
      const coastalPass = !marine && animal.destination !== null && (world.crossingOpen || !onLand(animal.x, animal.y))
        && (onCrossing(x, y) || onCrossing(animal.x, animal.y))
        && zones[animal.zone].island !== 'nacre' && zones[zone].island !== 'nacre'
      const midpointLand = onLand(midpoint.x, midpoint.y)
      if (marine ? zone !== 'ocean' || midpointLand
        : zone === 'ocean' ? !coastalPass || !onCrossing(x, y)
        : (!midpointLand || zones[zone].island !== zones[animal.zone].island) && !coastalPass) continue

      animal.x = x
      animal.y = y
      animal.heading = angle
      animal.traveledTodayKm += traveled
      animal.traveledTotalKm += traveled
      if (!marine && zone === 'ocean') return
      const changedIsland = zones[animal.zone].island !== zones[zone].island
      animal.zone = zone
      if (changedIsland) {
        log(world, 'población', entityLabel(animal) + ' cruzó hacia ' + zones[zone].name + '.', zone, animal.id)
      }
      return
    }
  }
}

function moveTowards(world: World, animal: Animal, target: Point, budget: number) {
  const separation = distanceKm(animal, target)
  if (separation > 0.001) move(world, animal, bearingTo(animal, target), Math.min(budget, separation))
}

function wander(world: World, animal: Animal, budget: number) {
  move(world, animal, animal.heading + between(world, -0.9, 0.9), budget)
}

function useCrossing(world: World, animal: Animal, budget: number) {
  if (animal.zone === 'nacre') return false
  const atSea = !onLand(animal.x, animal.y)
  if (!world.crossingOpen && !atSea) {
    animal.destination = null
    return false
  }
  const midpoint = (crossing.west + crossing.east) / 2
  if (!animal.destination && Math.abs(animal.y - crossing.y) < 38
      && Math.abs(animal.x - midpoint) < 120 && animal.energy > 76 && budget >= (isBasal(animal.species) ? 0.7 : 5)
      && random(world) < 0.015) {
    animal.destination = animal.zone === 'island' ? 'valley' : 'island'
  }
  if (!animal.destination) return false

  const eastbound = animal.destination === 'island'
  const entrance = eastbound ? crossing.west : crossing.east
  const endpoint = eastbound ? crossing.east : crossing.west
  const exit = { x: endpoint, y: crossingY(endpoint) }
  if (!atSea && zones[animal.zone].island === zones[animal.destination].island) {
    animal.destination = null
    return false
  }
  const beforeEntrance = eastbound ? animal.x < entrance - 1 : animal.x > entrance + 1
  const targetX = !atSea && beforeEntrance && !onCrossing(animal.x, animal.y)
    ? entrance : eastbound ? Math.min(endpoint, animal.x + 12) : Math.max(endpoint, animal.x - 12)
  const target = targetX === endpoint ? exit : { x: targetX, y: crossingY(targetX) }
  moveTowards(world, animal, target, budget)
  return true
}

function facilitateReproduction(world: World, animal: Animal, plant: Plant) {
  if (!isBasal(animal.species) && animal.species !== species[plant.species].facilitator) return
  const wasActive = plantReproductionBoost(world, plant).days > 0
  plant.lastFacilitation = { animalId: animal.id, day: world.day }
  if (!wasActive) {
    log(world, 'interacción', entityLabel(animal) + ' visitó a ' + entityLabel(plant)
      + ' y favoreció temporalmente su reproducción.', plant.zone, plant.id)
  }
}

function graze(world: World, animal: Animal, plants: Plant[], diet: GrazingDiet, stride: number) {
  const tolerance = gene(animal, 2)
  if (animal.energy > 70 && (animal.vitals?.hunger ?? 0) < 0.75 && random(world) < 0.21) {
    wander(world, animal, stride)
    return
  }
  const baseRange = 2 + stride * (1 + gene(animal, 3) * 1.2)
  const sensory = senses(animal, baseRange)
  const range = Math.max(sensory.vision, sensory.hearing, sensory.smell)
  let target: Plant | undefined
  let best = 0
  for (const plant of plants) {
    if (plant.died !== null || plant.biomass < 0.13 || !sameIsland(animal, plant) || latitudeSeparationKm(animal, plant) > range) continue
    const separation = distanceKm(animal, plant)
    if (!detects(animal, baseRange, separation, bearingTo(animal, plant) - animal.heading, 1)) continue
    const preference = plant.species === diet.preferred ? 0.24 : 0
    const score = (1 - separation / range) * 0.64 + plant.biomass * 0.31 + preference
      - compoundOf(plant) * (1 - tolerance) * 0.46
    if (score <= best) continue
    best = score
    target = plant
  }

  if (!target) {
    wander(world, animal, stride)
    return
  }
  moveTowards(world, animal, target, stride)
  if (distanceKm(animal, target) > 0.032) return
  if (animal.energy > 96) {
    facilitateReproduction(world, animal, target)
    return
  }

  const reserve = target.species === 'heather' ? 0.025 : 0.062
  const amount = Math.min(target.biomass - reserve, diet.bite * stats(animal).size / stats(target).size)
  const dose = amount * compoundOf(target) * 3.15
  target.biomass -= amount
  injure(target, amount * 100 / stats(target).aggression)
  updateVitals(animal, amount * 4, amount * 3, 0)
  const previousLoad = animal.load
  animal.load = clamp(animal.load + dose, 0, 1)
  animal.energy = Math.min(100 * stats(animal).stamina, animal.energy + amount * diet.nutrition * digestiveActivity(animal))
  if (target.species === 'heather') {
    target.defense = clamp(target.defense + amount * (2.4 + gene(target, 2) * 3.1) * Math.sqrt(stats(target).smell * stats(target).hearing) * reactionFactor(target), 0, 1)
  } else {
    target.biomass += amount * gene(target, 2) * 0.18
  }
  animal.contact = { kind: 'grazing', id: target.id, day: world.day, amount, dose }
  target.contact = { kind: 'grazing', id: animal.id, day: world.day, amount, dose }
  if (animal.load >= 0.33 && previousLoad < 0.33 && random(world) < 0.25) {
    log(world, 'interacción', entityLabel(animal) + ' acumuló compuesto amargo al comer brezo.', animal.zone, animal.id)
  }
  if (target.biomass < 0.043 || target.vitals?.health === 0) die(world, target, 'herbivoría')
  else facilitateReproduction(world, animal, target)
}

function hunt(world: World, predator: Animal, animals: Animal[], diet: HuntingDiet | null, stride: number) {
  if (diet && predator.energy > 50 && (predator.vitals?.hunger ?? 0) < 0.75) {
    wander(world, predator, stride * 0.24)
    return true
  }
  const baseRange = 2 + stride * (1.2 + gene(predator, 3) * 1.4)
  const sensory = senses(predator, baseRange)
  const range = Math.max(sensory.vision, sensory.hearing, sensory.smell)
  let prey: Animal | undefined
  let best = -Infinity
  for (const candidate of animals) {
    if (candidate.id === predator.id || candidate.died !== null || !sameIsland(predator, candidate)
      || latitudeSeparationKm(predator, candidate) > range) continue
    const relativeSize = stats(candidate).size * (0.45 + gene(candidate, 0) * 1.5) * Math.max(0.45, Math.min(1, ageOf(world, candidate) / species[candidate.species].maturity))
    const preference = diet ? diet.prey.indexOf(candidate.species) : relativeSize < stats(predator).size * (0.45 + gene(predator, 0) * 1.5) * 0.76 ? 0 : -1
    if (preference < 0) continue
    const separation = distanceKm(predator, candidate)
    const wind = Math.PI / 2 + Math.sin(world.day / 30) * Math.PI / 3
    const scent = 0.8 + 0.2 * Math.cos(bearingTo(candidate, predator) - wind)
    if (!detects(predator, baseRange, separation, bearingTo(predator, candidate) - predator.heading, scent)) continue
    const score = 1 - separation / range - preference * 0.17 + (1 - candidate.energy / 100) * 0.20
    if (score <= best) continue
    best = score
    prey = candidate
  }
  if (!prey) {
    if (diet) wander(world, predator, stride)
    return Boolean(diet)
  }

  moveTowards(world, predator, prey, stride)
  const separation = distanceKm(predator, prey)
  if (separation > 0.045 * stats(prey).size) return true
  const marine = species[predator.species].habitat === 'sea'
  const midpoint = destinationAt(predator, bearingTo(predator, prey), separation / 2)
  const midwayOnLand = onLand(midpoint.x, midpoint.y)
  if (marine === midwayOnLand) return true
  const chance = clamp(0.24 + gene(predator, 2) * 0.58 - gene(prey, 1) * 0.24, 0.10, 0.77)
  const preyGenes = stats(prey)
  if (preyGenes.timidity > 1 && random(world) < (preyGenes.timidity - 1) / (preyGenes.reaction + preyGenes.aggression)) {
    move(world, prey, bearingTo(prey, predator) + Math.PI, mobility(world, prey).kmPerDay * 0.3)
    return true
  }
  if (random(world) >= Math.min(1, chance * reactionFactor(predator) / reactionFactor(prey))) return true
  injure(prey, 100 * stats(predator).size)
  if (prey.vitals?.health !== 0) return true

  predator.energy = Math.min(100 * stats(predator).stamina, predator.energy + 55 + gene(prey, 0) * 31)
  updateVitals(predator, 0.8, 0.45, 0)
  predator.contact = { kind: 'hunt', id: prey.id, day: world.day }
  prey.contact = { kind: 'preyed', id: predator.id, day: world.day }
  die(world, prey, 'depredación')
  log(world, 'interacción', entityLabel(predator) + ' cazó a ' + entityLabel(prey) + '.', predator.zone, predator.id)
  return true
}

function feed(world: World, animal: Animal, animals: Animal[], plants: Plant[], condition: number) {
  const definition = species[animal.species]
  const marine = definition.habitat === 'sea'
  const predator = definition.diet.mode === 'carnivore'
  const tolerance = gene(animal, 2)
  const stride = mobility(world, animal).kmPerDay
  const traversing = !marine && !onLand(animal.x, animal.y)
  animal.load = Math.max(0, animal.load - (0.033 + tolerance * 0.16))
  const metabolism = predator ? 3.1 + gene(animal, 0) * 1.45 : 4.3 + gene(animal, 0) * 2.8
  animal.energy -= metabolism * stats(animal).metabolism * (traversing ? 0.38 : 1) + Math.max(0, (marine ? 0.55 : 0.36) - condition) * 7
    + Math.max(0, animal.load - 0.18) * (6.4 - tolerance * 3.5)
  updateVitals(animal, 0, marine ? 0.2 : condition * 0.22)
  if (!marine && useCrossing(world, animal, stride)) return
  if (!marine && (animal.vitals?.thirst ?? 0) > 0.75) {
    const currentMoisture = moistureAt(world, animal.zone)
    const wetter = zoneIds.filter((zone) => zones[zone].island === zones[animal.zone].island
      && zones[zone].habitat === 'land' && moistureAt(world, zone) > currentMoisture + 0.1)
      .sort((a, b) => moistureAt(world, b) - moistureAt(world, a))[0]
    if (wetter) {
      moveTowards(world, animal, zones[wetter], stride)
      return
    }
  }

  if (isBasal(animal.species) && definition.diet.mode === 'herbivore') {
    const traits = phenotype(animal)
    // Background microbial food supports small animals while larger bodies still benefit from grazing or prey.
    const biofilm = 5.8 + 3.4 * condition + 0.8 * localAdaptation(world, animal) - gene(animal, 6) * 1.8
    animal.energy = Math.min(100 * stats(animal).stamina, animal.energy + biofilm)
    if (animal.energy < (traits.diet === 'hunter' ? 90 : 72) && traits.diet !== 'grazer'
      && random(world) < (traits.diet === 'hunter' ? 0.78 : 0.37) && hunt(world, animal, animals, null, stride)) return
    graze(world, animal, plants, definition.diet, stride * (traits.roaming === 'resident' ? 0.72 : 1))
    return
  }

  if (definition.diet.mode === 'carnivore') hunt(world, animal, animals, definition.diet, stride)
  else if (definition.diet.mode === 'herbivore') graze(world, animal, plants, definition.diet, stride)
}

function readyToReproduce(world: World, entity: Entity) {
  const definition = species[entity.species]
  return entity.died === null && !(entity.kind === 'fauna' && entity.cryptobiosis)
    && ageOf(world, entity) >= definition.maturity
    && world.day - entity.lastReproduced >= definition.breedingInterval
}

function reproduceAnimals(world: World, animals: Animal[], habitat: Habitat) {
  let count = animals.filter((animal) => animal.died === null).length
  const maximum = habitatCapacity(world, habitat, 'fauna')
  const islandCounts = new Map<string | null, number>()
  const islandAdaptation = new Map<string | null, number>()
  const adaptation = new Map<number, number>()
  for (const animal of animals) {
    if (animal.died !== null) continue
    const island = zones[animal.zone].island
    islandCounts.set(island, (islandCounts.get(island) ?? 0) + 1)
    if (isBasal(animal.species)) {
      const match = localAdaptation(world, animal)
      adaptation.set(animal.id, match)
      islandAdaptation.set(island, (islandAdaptation.get(island) ?? 0) + match)
    }
  }
  for (const [island, sum] of islandAdaptation) islandAdaptation.set(island, sum / (islandCounts.get(island) ?? 1))
  for (const mother of animals) {
    if (count >= maximum) break
    const definition = species[mother.species]
    const basal = isBasal(mother.species)
    const island = zones[mother.zone].island
    const localCount = islandCounts.get(island) ?? 0
    const localMean = islandAdaptation.get(island) ?? 0
    const fertility = basal ? clamp(0.32 + 0.57 * (adaptation.get(mother.id) ?? 0) / (0.05 + localMean), 0.32, 1.25) : 1
    if (!readyToReproduce(world, mother) || mother.sex !== 'female' || mother.energy < 73
      || (basal && habitat === 'land' && localCount >= landFaunaLimit(island))
      || random(world) >= definition.fertility * fertility
      || (habitat === 'land' && !onLand(mother.x, mother.y))) continue
    let father: Animal | undefined
    let best = 0
    let chance = 0
    const mateRange = basal ? 4 : 2.4
    for (const candidate of animals) {
      if (candidate.species !== mother.species || candidate.sex !== 'male' || candidate.died !== null
        || candidate.energy <= 52 || ageOf(world, candidate) < definition.maturity || !sameIsland(candidate, mother)
        || latitudeSeparationKm(candidate, mother) >= mateRange
        || (habitat === 'land' && !onLand(candidate.x, candidate.y))) continue
      const separation = distanceKm(candidate, mother)
      if (separation >= mateRange) continue
      if (!basal) { father = candidate; break }
      const distance = geneticDistance(mother, candidate)
      if (distance === null) continue
      const compatibility = compatibilityAt(distance)
      const score = compatibility * (0.25 + 0.75 * (adaptation.get(candidate.id) ?? 0)) * (1 - separation / 11)
      if (score > best) { father = candidate; best = score; chance = compatibility }
    }
    if (!father || (basal && random(world) >= chance)) continue
    const child = addEntity(world, mother.species, mother, inheritFromPair(world, mother, father))
    if (child.kind === 'fauna') child.lineage = mother.lineage
    mother.energy -= basal ? 17 : 30
    mother.lastReproduced = world.day
    count++
    islandCounts.set(island, localCount + 1)
    log(world, 'nacimiento', 'Nació ' + entityLabel(child) + ', ' + definition.name.toLowerCase() + '.', child.zone, child.id)
  }
}

function trackSpecies(world: World, animals: Animal[]) {
  const groups = reproductiveGroups(animals.filter((animal) => animal.died === null && animal.lineage))
  const seen = new Set<string>()
  const pending: PendingSplit[] = []
  for (const group of groups) {
    const tally = new Map<string, number>()
    for (const { lineage } of group) {
      if (lineage) tally.set(lineage, (tally.get(lineage) ?? 0) + 1)
    }
    const ancestry = [...tally].sort((first, second) => second[1] - first[1]).map(([id]) => id)
    let lineage = ancestry.find((id) => !seen.has(id))
    if (!lineage) {
      const mature = group.filter((animal) => ageOf(world, animal) >= species[animal.species].maturity)
      const representative = mature.find((animal) => animal.generation >= 3)
      if (!representative || group.length < 5 || !mature.some((animal) => animal.sex === 'female')
        || !mature.some((animal) => animal.sex === 'male') || !isBasal(representative.species)) continue
      const ids = new Set(group.map((animal) => animal.id))
      const parent = ancestry[0]
      const previous = world.pendingSplits.find((split) => split.parent === parent
        && split.members.filter((id) => ids.has(id)).length >= Math.min(split.members.length, ids.size) * 0.5)
      const day = previous?.day ?? world.day
      if (world.day - day < 24) {
        pending.push({ parent, day, members: [...ids] })
        continue
      }
      lineage = 'E-' + String(world.nextLineage++).padStart(2, '0')
      const entry = { id: lineage, root: representative.species, parent, day: world.day, specimen: representative.id }
      world.lineages[lineage] = entry
      log(world, 'especiación', lineageName(entry) + ' se separó reproductivamente de ' + lineageName(world.lineages[entry.parent]) + '.', representative.zone, representative.id)
    }
    seen.add(lineage)
    for (const animal of group) animal.lineage = lineage
  }
  world.pendingSplits = pending
}

function reproducePlants(world: World, plants: Plant[], conditions: Record<ZoneId, number>, habitat: Habitat) {
  let count = plants.filter((plant) => plant.died === null).length
  for (const parent of plants) {
    if (count >= capacity[habitat].flora) break
    if (!readyToReproduce(world, parent) || conditions[parent.zone] < 0.31 || parent.biomass < 0.69) continue
    const definition = species[parent.species]
    const { multiplier } = plantReproductionBoost(world, parent)
    if (random(world) >= Math.min(1, definition.fertility * multiplier)) continue
    const dispersal = offspringDispersalKm(parent)
    const longRange = random(world) < 0.05 ? 4 : 1
    const point = destinationAt(parent, between(world, 0, Math.PI * 2), random(world) * dispersal * longRange)
    const zone = zoneAt(point.x, point.y)
    if (zones[zone].island !== zones[parent.zone].island || conditions[zone] < 0.31) continue
    if (habitat === 'sea' && !suitableDepth(parent.species, depthAt(point.x, point.y))) continue
    const crowding = plants.filter((candidate) => candidate.died === null && latitudeSeparationKm(candidate, point) < 0.16
      && distanceKm(candidate, point) < 0.16).length
    if (crowding > 4) continue
    const offspring = addEntity(world, parent.species, point, inheritFromSingle(world, parent))
    parent.biomass -= 0.11
    parent.lastReproduced = world.day
    count++
    log(world, 'nacimiento', 'Brotó ' + entityLabel(offspring) + ', ' + definition.name.toLowerCase() + '.', offspring.zone, offspring.id)
  }
}

function blobContact(blobby: BlobAnimal, element: ElementId, day: number, strength = 1) {
  const contact = expose(blobby.physiology, element, day, elements[element].damage * strength, blobTraits(blobby).resistance)
  blobby.physiology = contact.physiology
  blobby.energy -= contact.damage
  injure(blobby, contact.damage)
}

function findCorpse(world: World, blob: BlobAnimal, corpses: Corpse[], inTerritory: (point: Point) => boolean, range: number) {
  // Blobs only approach carrion while hunger is below the 50% threshold.
  if ((blob.vitals?.hunger ?? 0) >= 0.5) return
  let nearest: Entity | undefined
  let closest = range
  for (const { id } of corpses) {
    const food = world.corpses[id]
    if (!food || food.reservedBy !== undefined || food.eaters.includes(blob.id)) continue
    const body = world.entities[id]
    if (latitudeSeparationKm(blob, body, PRIMORDIAL_RADIUS_KM) >= closest) continue
    const separation = distanceKm(blob, body, PRIMORDIAL_RADIUS_KM)
    if (separation >= closest) continue
    if (!inTerritory(body)) continue
    nearest = body
    closest = separation
  }
  return nearest && { body: nearest, separation: closest }
}

export function depositCorpseNutrients(world: World, body: Entity) {
  if (random(world) >= 0.5) return undefined
  const points = isBlob(body) ? blobTraits(body).capacity : 50
  recordDecomposition(world.nutrients, body, world.day, points)
}

function logNutrientActivation(world: World, created: ReturnType<typeof advanceNutrientCycle>['activated'][number]) {
  log(world, 'ambiente', created.split
    ? `La zona de nutrientes superó 2000 puntos y se dividió en las zonas ${created.zones.map((zone) => zone.id).join(', ')}.`
    : created.mergedIds.length
      ? `Las zonas de nutrientes ${created.mergedIds.join(', ')} se fusionaron en la zona ${created.zone.id} con ${Math.round(created.zone.remaining)} puntos.`
      : `Apareció la zona de nutrientes ${created.zone.id} con ${Math.round(created.zone.remaining)} puntos.`)
}

function eatCorpse(world: World, blob: BlobAnimal, body: Entity, traits: ReturnType<typeof blobTraits>) {
  const corpse = world.corpses[body.id]
  if (!corpse || corpse.reservedBy !== undefined || corpse.eaters.includes(blob.id)
    || distanceKm(blob, body, PRIMORDIAL_RADIUS_KM) > 0.065) return
  const element = body.species === 'bite' ? 'biteCorpse' : 'corpse'
  const food = elements[element]
  const meal = expose(blob.physiology, element, world.day, food.damage, traits.resistance)
  blob.physiology = meal.physiology
  const gained = Math.min(food.food, Math.max(0, traits.capacity - blob.energy))
  blob.energy = Math.min(traits.capacity, blob.energy + gained) - meal.damage
  injure(blob, meal.damage)
  updateVitals(blob, gained / 60, 0.2, 0)
  if (body.species === 'blob' && blob.vitals && blob.vitals.health > 0) {
    blob.vitals = { ...blob.vitals, health: Math.min(maxHealth(blob), blob.vitals.health + gained) }
  }
  const eaters = [...corpse.eaters, blob.id]
  const depleted = eaters.length >= corpseMeals
  if (depleted) {
    delete world.corpses[body.id]
    depositCorpseNutrients(world, body)
  }
  else world.corpses[body.id] = { ...corpse, eaters }
  const damage = Math.round(meal.damage * 100) / 100
  log(world, 'interacción', `${entityLabel(blob)} comió del cadáver ${entityLabel(body)}. Ganó ${Math.round(gained * 100) / 100} de energía${body.species === 'blob' ? ` y recuperó hasta ${Math.round(gained * 100) / 100} de vida` : ''}; recibió ${damage} de daño.${depleted ? ' El cadáver se agotó.' : ''}`, undefined, blob.id)
}

function findAquaticPrey(blob: BlobAnimal, prey: Bite[], inTerritory: (point: Point) => boolean, range: number) {
  let closest = range
  let target: Bite | undefined
  for (const candidate of prey) {
    if (candidate.died !== null || latitudeSeparationKm(blob, candidate, PRIMORDIAL_RADIUS_KM) >= closest) continue
    const separation = distanceKm(blob, candidate, PRIMORDIAL_RADIUS_KM)
    if (separation >= closest || !inTerritory(candidate)) continue
    target = candidate
    closest = separation
  }
  return target && { target, separation: closest }
}

type DailyPatch = Patch & { strength: number; nutrientId?: number; growthZoneId?: number }
type NutrientLookup = Map<number, NutrientZone>

function swimBlob(world: World, blob: BlobAnimal, corpses: Corpse[], aquaticPrey: Bite[], guardedBodies: Entity[],
  patches: DailyPatch[], nutrientLookup: NutrientLookup, hasNutrients: boolean, adultBites: Bite[]) {
  const currentPatch = (patch: DailyPatch) => {
    if (patch.nutrientId === undefined) return patch
    const zone = nutrientLookup.get(patch.nutrientId)
    return zone && { ...patch, radiusKm: nutrientZoneRadius(zone, world.day), strength: nutrientZoneStrength(zone, world.day) }
  }
  const rationFrom = (patch: DailyPatch) => {
    const portion = elements[patch.element].food
    if (patch.nutrientId === undefined) return portion * patch.strength
    return Math.min(portion, nutrientLookup.get(patch.nutrientId)?.remaining ?? 0)
  }
  let traits = blobTraits(blob)
  const budget = mobility(world, blob).kmPerDay
  const center = blob.territoryCenter
  const inTerritory = (point: Point) => !center || distanceKm(center, point, PRIMORDIAL_RADIUS_KM) <= traits.territoryKm
  let hunting = (blob.energy < traits.capacity * 0.91 || (blob.vitals?.hunger ?? 0) > 0.75) ? findAquaticPrey(blob, aquaticPrey, inTerritory, senses(blob, hasNutrients ? 4.5 : 12).vision) : undefined
  let scavenging = (blob.vitals?.hunger ?? 0) < 0.5
    ? findCorpse(world, blob, corpses, inTerritory, senses(blob, hasNutrients ? 2.2 : 5).smell) : undefined
  const perceptionKm = 3 + 9 * stats(blob).intuition * stats(blob).vision
  let corpseToAvoid: Entity | undefined
  let corpseDistance = senses(blob, hasNutrients ? 2.2 : 5).smell
  if ((blob.vitals?.hunger ?? 0) >= 0.5) {
    for (const { id } of corpses) {
      const food = world.corpses[id]
      const body = world.entities[id]
      if (!food || food.reservedBy !== undefined || !body || latitudeSeparationKm(blob, body, PRIMORDIAL_RADIUS_KM) >= corpseDistance) continue
      const separation = distanceKm(blob, body, PRIMORDIAL_RADIUS_KM)
      if (separation < corpseDistance) { corpseToAvoid = body; corpseDistance = separation }
    }
  }
  let nearestBite: Bite | undefined
  let biteDistance = perceptionKm
  for (const bite of adultBites) {
    if (bite.died !== null || bite.bite.stage !== 'adult'
      || latitudeSeparationKm(blob, bite, PRIMORDIAL_RADIUS_KM) >= biteDistance) continue
    const separation = distanceKm(blob, bite, PRIMORDIAL_RADIUS_KM)
    if (separation < biteDistance) { nearestBite = bite; biteDistance = separation }
  }
  let target: DailyPatch | undefined
  let best = -Infinity
  const nearbyFood = (hunting?.separation ?? scavenging?.separation ?? Infinity) <= 1.5
  const pursueAnimal = !nearestBite && (hunting || scavenging) && (hasNutrients || nearbyFood)
  for (const entry of pursueAnimal ? [] : patches) {
    const patch = currentPatch(entry)
    if (!patch) continue
    const food = rationFrom(patch)
    if (food === 0 || !inTerritory(patch)) continue
    const separation = distanceKm(blob, patch, PRIMORDIAL_RADIUS_KM)
    const trip = Math.max(0, separation - patch.radiusKm * 0.80)
    const decayDeposit = patch.nutrientId !== undefined
    const searchRange = 11 + gene(blob, 3) * 5 + 8 * (1 - traits.muscle)
    if (trip > searchRange + (decayDeposit ? 10 : 0)) continue
    const safety = nearestBite ? distanceKm(patch, nearestBite, PRIMORDIAL_RADIUS_KM) - biteDistance : 0
    if (nearestBite && safety <= 0) continue
    const score = nearestBite ? -trip + Math.min(safety, perceptionKm) * 0.12 : food - trip * (decayDeposit ? 0.40 : 0.55)
    if (score > best) { target = patch; best = score }
  }

  if (target && !pursueAnimal) {
    hunting = undefined
    scavenging = undefined
  }
  const direct = target && distanceKm(blob, target, PRIMORDIAL_RADIUS_KM) > target.radiusKm * 0.64
  const escapeBudget = budget + (nearestBite ? traits.jumpRangeKm : 0)
  const escape = nearestBite && (!target || distanceKm(blob, target, PRIMORDIAL_RADIUS_KM) < 0.5)
    ? destinationAt(blob, bearingTo(nearestBite, blob), Math.min(escapeBudget, perceptionKm), PRIMORDIAL_RADIUS_KM) : undefined
  const corpseRetreat = corpseToAvoid ? destinationAt(blob, bearingTo(blob, corpseToAvoid) + Math.PI,
    Math.min(budget, corpseDistance + 0.5), PRIMORDIAL_RADIUS_KM) : undefined
  const destination = escape ?? (!nearestBite ? corpseRetreat ?? hunting?.target ?? scavenging?.body : undefined) ?? (direct ? target : undefined)
  let heading = destination ? bearingTo(blob, destination) : blob.heading + between(world, -0.55, 0.55)
  const foodDistance = hunting?.separation ?? scavenging?.separation
  let travel = !nearestBite && foodDistance !== undefined ? Math.min(budget, foodDistance)
    : (nearestBite ? escapeBudget : budget) * (destination ? 1 : 0.58)
  let point = destinationAt(blob, heading, travel, PRIMORDIAL_RADIUS_KM)
  if (center && !inTerritory(point)) {
    heading = bearingTo(blob, center)
    travel = Math.min(budget, distanceKm(blob, center, PRIMORDIAL_RADIUS_KM))
    point = destinationAt(blob, heading, travel, PRIMORDIAL_RADIUS_KM)
  }
  const guarded = guardedBodies.find((body) => latitudeSeparationKm(point, body, PRIMORDIAL_RADIUS_KM) <= 0.18
    && distanceKm(point, body, PRIMORDIAL_RADIUS_KM) <= 0.18)
  if (guarded) {
    const retreat = bearingTo(blob, guarded) + Math.PI
    const away = destinationAt(blob, retreat, budget, PRIMORDIAL_RADIUS_KM)
    heading = retreat
    travel = inTerritory(away) ? budget : 0
    point = travel ? away : blob
  }
  // Stop at the last water sample so a swim cannot cross an island.
  const steps = Math.ceil(travel / 0.2)
  for (let step = 1; step <= steps; step++) {
    const sample = destinationAt(blob, heading, travel * step / steps, PRIMORDIAL_RADIUS_KM)
    if (primordialTerrainHeight(sample.x, sample.y) <= SHORELINE || traits.canWalk || traits.canFly) continue
    travel *= (step - 1) / steps
    point = travel ? destinationAt(blob, heading, travel, PRIMORDIAL_RADIUS_KM) : blob
    heading += Math.PI / 2
    break
  }
  const movementCost = traits.canFly ? traits.flightEnergyPerKm
    : primordialTerrainHeight(blob.x, blob.y) > SHORELINE ? traits.walkEnergyPerKm : traits.energyPerKm
  blob.heading = heading
  blob.x = point.x
  blob.y = point.y
  blob.zone = primordialTerrainHeight(point.x, point.y) > SHORELINE ? 'island' : 'ocean'
  blob.traveledTodayKm = travel
  blob.traveledTotalKm += travel
  const temperature = world.climate.ocean.temperature
  blob.energy -= travel * movementCost + traits.maintenance * stats(blob).metabolism
    + Math.max(0, Math.abs(temperature - 22) - 3) * 0.32

  const exposures = new Map<ElementId, number>()
  let intake = 0
  let source: number | undefined
  let insideNutrientZone: number | undefined
  for (const entry of patches) {
    const patch = currentPatch(entry)
    if (!patch || patch.strength <= 0 || latitudeSeparationKm(blob, patch, PRIMORDIAL_RADIUS_KM) > patch.radiusKm
      || distanceKm(blob, patch, PRIMORDIAL_RADIUS_KM) > patch.radiusKm) continue
    const growthZoneId = patch.growthZoneId ?? patch.nutrientId
    if (growthZoneId !== undefined && (insideNutrientZone === undefined || growthZoneId === blob.nutrientZoneId))
      insideNutrientZone = growthZoneId
    exposures.set(patch.element, Math.max(exposures.get(patch.element) ?? 0, patch.strength))
    const available = rationFrom(patch)
    if (available > intake) {
      intake = available
      source = patch.nutrientId
    }
  }
  const adultInZone = insideNutrientZone !== undefined && ageOf(world, blob) >= species.blob.maturity
  blob.nutrientDays = adultInZone
    ? (insideNutrientZone === blob.nutrientZoneId ? blob.nutrientDays ?? 0 : 0) + 1 : 0
  blob.nutrientZoneId = insideNutrientZone
  if (adultInZone && blob.nutrientDays % 5 === 0) {
    const previousHealth = maxHealth(blob)
    blob.nutrientGrowthCycles = (blob.nutrientGrowthCycles ?? 0) + 1
    let mutationLabel = ''
    if (random(world) < 0.10) {
      const loci = [0, 1, 2, 3, 4].filter((locus) => isOpenBlobAllele(blob.species, locus)
        || gene(blob, locus) < 1)
      if (loci.length) {
        const locus = loci[Math.floor(random(world) * loci.length)]
        const limit = isOpenBlobAllele(blob.species, locus) ? 0.05 : Math.min(0.05, 1 - gene(blob, locus))
        const delta = between(world, 0, limit)
        blob.growthMutations = [...(blob.growthMutations ?? []), { locus, delta, day: world.day }]
        mutationLabel = ` y desarrolló una mutación heredable en ${species.blob.genes[locus]}`
      }
    }
    const grown = blobTraits(blob)
    blob.energy += grown.capacity - traits.capacity
    if (blob.vitals) blob.vitals = { ...blob.vitals, health: blob.vitals.health + maxHealth(blob) - previousHealth }
    traits = grown
    log(world, 'ambiente', `${entityLabel(blob)} aumentó un 0,25 % su tamaño, masa y energía máxima tras 5 días en la misma zona de nutrientes${mutationLabel}.`, undefined, blob.id)
  }
  for (const [element, strength] of exposures) blobContact(blob, element, world.day, strength)
  const absorption = 0.78 + gene(blob, 2) * 0.52
  const gained = Math.max(0, Math.min(traits.capacity - blob.energy, intake * absorption))
  blob.energy = Math.min(traits.capacity, blob.energy + gained)
  updateVitals(blob, gained / 60, 0.25)
  if (source !== undefined && gained > 0) {
    const updated = spendNutrients(world.nutrients, source, gained / absorption)
    if (updated === null) {
      nutrientLookup.delete(source)
      log(world, 'ambiente', `Se agotó la zona de nutrientes ${source}.`)
    } else if (updated) nutrientLookup.set(source, updated)
  }
  if (scavenging && distanceKm(blob, scavenging.body, PRIMORDIAL_RADIUS_KM) <= 0.065) eatCorpse(world, blob, scavenging.body, traits)
  if (!nearestBite && hunting && distanceKm(blob, hunting.target, PRIMORDIAL_RADIUS_KM) <= 0.065 * stats(hunting.target).size) {
    const prey = hunting.target
    const larva = prey.bite.stage === 'larva'
    blob.energy = Math.min(traits.capacity, blob.energy + elements.bit.food)
    updateVitals(blob, 1, 0.25, 0)
    if (larva) blobContact(blob, 'bit', world.day)
    blob.contact = { kind: 'hunt', id: prey.id, day: world.day }
    prey.contact = { kind: 'preyed', id: blob.id, day: world.day }
    die(world, prey, `la caza de ${entityLabel(blob)}`)
    delete world.corpses[prey.id]
    log(world, 'interacción', `${entityLabel(blob)} se comió al ${larva ? 'Bit' : 'Bite en la costa'} ${entityLabel(prey)}.`, undefined, blob.id)
  }
}

function recordBlobBirth(world: World, child: BlobAnimal) {
  log(world, 'nacimiento', child.cryptobiosis
    ? `${entityLabel(child)} comenzó su criptobiosis tras la gestación.`
    : `Nació ${entityLabel(child)} por reproducción sexual.`, undefined, child.id)
  if (child.bodyChange) {
    log(world, 'anatomía', `${entityLabel(child)} · ${bodyChangeLabels[child.bodyChange.kind]}.`, undefined, child.id)
  }
}

function reproduceBlobs(world: World, blobs: BlobAnimal[]) {
  let plannedPopulation = 0
  for (const mother of blobs) {
    if (mother.died !== null) continue
    plannedPopulation++
    const gestation = mother.gestation
    if (!gestation) continue
    plannedPopulation += gestation.offspring.length
    if (world.day < gestation.due) continue
    const father = world.entities[gestation.father] as BlobAnimal
    for (const birth of gestation.offspring) {
      const child = addEntity(world, 'blob', mother, birth) as BlobAnimal
      child.physiology = inheritTolerance(child.physiology, mother.physiology, father.physiology)
      if (world.scenario === 'primordial') {
        child.cryptobiosis = true
        child.cryptobiosisSince = world.day
      }
      recordBlobBirth(world, child)
    }
    delete mother.gestation
  }

  const ready = (blob: BlobAnimal, reserve: number) =>
    !blob.gestation && readyToReproduce(world, blob) && blob.energy >= blobTraits(blob).capacity * reserve
  for (const mother of blobs) {
    if (plannedPopulation >= blobPopulationLimit) break
    if (mother.sex !== 'female' || !ready(mother, 0.64)) continue
    const nearbyBlobCorpses = Object.values(world.corpses).filter(({ id }) => {
      const body = world.entities[id]
      return isBlob(body) && body.died !== null
        && distanceKm(mother, body, PRIMORDIAL_RADIUS_KM) < 500
    }).length
    const corpseTriggered = nearbyBlobCorpses >= 10
    if (!corpseTriggered && random(world) >= species.blob.fertility) continue
    let father: BlobAnimal | undefined
    let closest = Infinity
    const pairLimit = 0.90
    for (const candidate of blobs) {
      if (candidate.sex !== 'male' || !ready(candidate, 0.69)) continue
      if (latitudeSeparationKm(mother, candidate, PRIMORDIAL_RADIUS_KM) >= pairLimit) continue
      const separation = distanceKm(mother, candidate, PRIMORDIAL_RADIUS_KM)
      if (separation >= pairLimit || separation >= closest) continue
      father = candidate
      closest = separation
    }
    if (!father) continue
    const count = world.scenario === 'primordial' ? 3 : 2 + Math.floor(random(world) * 7)
    if (plannedPopulation + count > blobPopulationLimit) continue
    const mate = father
    const offspring = Array.from({ length: count }, () => inheritFromPair(world, mother, mate))
    const location = { x: mother.x, y: mother.y }
    mother.gestation = { due: world.day + 10, father: father.id, offspring }
    mother.energy -= blobTraits(mother).capacity * breedingCosts.female / 100
    mother.lastReproduced = world.day
    mother.territoryCenter = location
    father.guardingMother = mother.id
    father.energy -= blobTraits(father).capacity * breedingCosts.male / 100
    father.lastReproduced = world.day
    father.territoryCenter = location
    plannedPopulation += count
    log(world, 'interacción', `${entityLabel(mother)} comenzó una gestación de diez días.`, undefined, mother.id)
  }
}

function advancePrimordial(world: World) {
  if (world.day === soupEndDay) log(world, 'ambiente', 'Día 100. Se agotaron por completo los nutrientes de la Sopa.')
  for (const patch of primordialPatches) {
    if (patch.endDay !== world.day || !patch.label) continue
    if (patch.element === 'biofilm') log(world, 'ambiente', `Se agotó el biofilm de ${patch.label}.`)
    else if (patch.element === 'salt') log(world, 'ambiente', 'Desapareció la llanura salina.')
    else if (patch.element === 'vent') log(world, 'ambiente', 'Desaparecieron las surgencias termales.')
  }
  const { expired, activated } = advanceNutrientCycle(world.nutrients, world.day, () => random(world))
  for (const zone of expired) log(world, 'ambiente', `Se dispersó la zona de nutrientes ${zone.id}.`)
  for (const created of activated) logNutrientActivation(world, created)
  const corpses = Object.values(world.corpses).filter((corpse) => {
    if (world.day < corpse.expires || corpse.reservedBy !== undefined) return true
    depositCorpseNutrients(world, world.entities[corpse.id])
    delete world.corpses[corpse.id]
    return false
  })
  const blobs: BlobAnimal[] = []
  const bites: Bite[] = []
  for (const id of world.active) {
    const entity = world.entities[id]
    if (isBlob(entity)) {
      const blob = { ...entity }
      world.entities[id] = blob
      blobs.push(blob)
    } else if (isBite(entity)) {
      const bite = { ...entity, bite: { ...entity.bite } }
      world.entities[id] = bite
      bites.push(bite)
    }
  }
  for (const blob of blobs) {
    blob.driftedTodayKm = 0
    if (blob.cryptobiosis) continue
    if (corpses.some(({ id, reservedBy }) => reservedBy === undefined
      && world.entities[id] && latitudeSeparationKm(blob, world.entities[id], PRIMORDIAL_RADIUS_KM) < 0.1
      && distanceKm(blob, world.entities[id], PRIMORDIAL_RADIUS_KM) < 0.1)) continue
    let carriedBy: (typeof primordialPatches)[number] | undefined
    let nearest = Infinity
    for (const patch of primordialPatches) {
      if (patchStrength(patch, world.day) <= 0) continue
      const previous = initialPatchAt(patch, world.day - 1, world.seed)
      const separation = distanceKm(blob, previous, PRIMORDIAL_RADIUS_KM)
      if (separation > patchRadiusKm(patch, world.day - 1) || separation >= nearest) continue
      nearest = separation
      carriedBy = patch
    }
    if (!carriedBy) continue
    const previous = initialPatchAt(carriedBy, world.day - 1, world.seed)
    const current = initialPatchAt(carriedBy, world.day, world.seed)
    const moved = destinationAt(current, bearingTo(previous, blob), nearest, PRIMORDIAL_RADIUS_KM)
    if (primordialTerrainHeight(moved.x, moved.y) > SHORELINE) continue
    blob.driftedTodayKm = distanceKm(blob, moved, PRIMORDIAL_RADIUS_KM)
    blob.x = moved.x
    blob.y = moved.y
  }
  advanceBits(world, bites)
  const aquaticPrey = bites.filter((bite) => bite.died === null
    && (bite.bite.stage === 'larva' || isCoastalBite(bite, world.day)))
  const guardedBodies = corpses.flatMap(({ id, reservedBy }) => reservedBy === undefined ? [] : [world.entities[id]])
  const patches: DailyPatch[] = []
  for (const [index, patch] of primordialPatches.entries()) {
    const strength = patchStrength(patch, world.day)
    if (strength <= 0) continue
    const radiusKm = patchRadiusKm(patch, world.day)
    const position = initialPatchAt(patch, world.day, world.seed)
    const crowd = patch.refuge ? blobs.filter((blob) => distanceKm(blob, position, PRIMORDIAL_RADIUS_KM) <= radiusKm).length : 0
    patches.push({ ...position, radiusKm, strength: strength / (1 + crowd / 24), growthZoneId: -(index + 1) })
  }
  const hasNutrients = patches.some((patch) => !patch.refuge && elements[patch.element].food > 0)
  const nutrientLookup: NutrientLookup = new Map(world.nutrients.zones.map((zone) => [zone.id, zone]))
  for (const zone of world.nutrients.zones) {
    patches.push({ ...zone, element: 'biofilm', strength: 1, nutrientId: zone.id })
  }
  const adultBites = bites.filter((bite) => bite.died === null && bite.bite.stage === 'adult')
  for (const blob of blobs) {
    if (blob.cryptobiosis) {
      const hasTouchedFood = patches.some((patch) => patch.strength > 0 && !patch.refuge
        && elements[patch.element].food > 0
        && latitudeSeparationKm(blob, patch, PRIMORDIAL_RADIUS_KM) <= patch.radiusKm
        && distanceKm(blob, patch, PRIMORDIAL_RADIUS_KM) <= patch.radiusKm)
      if (!hasTouchedFood) continue
      blob.cryptobiosis = false
      blob.cryptobiosisDays = (blob.cryptobiosisDays ?? 0) + Math.max(0, world.day - (blob.cryptobiosisSince ?? world.day))
      delete blob.cryptobiosisSince
      log(world, 'nacimiento', `${entityLabel(blob)} salió de la criptobiosis al tocar una zona de nutrientes.`, undefined, blob.id)
    }
    const damage = polarColdDamage(blob, world.day, coldTolerance(individualMassKg(world, blob), true))
    blob.energy -= damage
    injure(blob, damage)
    if (damage > 0 && (blob.energy <= 0 || blob.vitals?.health === 0)) die(world, blob, 'exposición al frío')
    else swimBlob(world, blob, corpses, aquaticPrey, guardedBodies, patches, nutrientLookup, hasNutrients, adultBites)
  }
  const latitudeBands = new Map<number, number[]>()
  const bandHeight = 0.22 * WORLD_HEIGHT / (2 * PRIMORDIAL_RADIUS_KM)
  for (let index = 0; index < blobs.length; index++) {
    const band = Math.floor(blobs[index].y / bandHeight)
    const members = latitudeBands.get(band) ?? []
    members.push(index)
    latitudeBands.set(band, members)
  }
  for (let first = 0; first < blobs.length; first++) {
    const a = blobs[first]
    if (a.cryptobiosis || a.energy <= 0) continue
    const band = Math.floor(a.y / bandHeight)
    const neighbors = [band - 1, band, band + 1].flatMap((key) => latitudeBands.get(key) ?? [])
      .filter((index) => index > first).sort((left, right) => left - right)
    for (const second of neighbors) {
      const b = blobs[second]
      if (b.cryptobiosis || b.energy <= 0 || latitudeSeparationKm(a, b, PRIMORDIAL_RADIUS_KM) > 0.22 || distanceKm(a, b, PRIMORDIAL_RADIUS_KM) > 0.22) continue
      const interaction = blobClash(a, b)
      const attackFromA = blobAttack(world, a, b)
      const attackFromB = blobAttack(world, b, a)
      recordEncounter(a, b, world.day, interaction, attackFromB, attackFromA)
      recordEncounter(b, a, world.day, interaction, attackFromA, attackFromB)
      if (interaction.loser !== null) {
        const loser = interaction.loser === a.id ? a : b
        const winner = loser === a ? b : a
        const damage = clashDamage / blobTraits(winner).nutrientVolume
        log(world, 'interacción', `${entityLabel(loser)} recibió ${Math.round(damage * 100) / 100} de daño en un encuentro entre Blobs.`, undefined, loser.id)
      }
      if (a.energy <= 0) break
    }
  }
  for (const blob of blobs) {
    if (blob.died !== null) continue
    if (blob.cryptobiosis) continue
    if (blob.energy <= 0 || blob.vitals?.health === 0) die(world, blob, blob.lastEncounter?.day === world.day && blob.lastEncounter.damage > 0 ? 'un choque con otro Blob' : 'agotamiento')
    else if (ageOf(world, blob) > species.blob.lifespan + Math.min(1, gene(blob, 0)) * 26) die(world, blob, 'vejez')
  }
  advanceBites(world, bites, blobs)
  reproduceBlobs(world, blobs)
  world.active = world.active.filter((id) => world.entities[id].died === null)
}

function blobAttack(world: World, attacker: BlobAnimal, target: BlobAnimal) {
  if (!canAttack(attacker.sex, target.sex)) return 0
  const { attackChance, attackDamage } = blobTraits(attacker)
  if (attackChance === 0 || random(world) >= attackChance * reactionFactor(attacker)) return 0
  log(world, 'interacción', `${entityLabel(attacker)} atacó a ${entityLabel(target)} e infligió ${Math.round(attackDamage * 100) / 100} puntos de daño.`, undefined, target.id)
  return attackDamage
}

function recordEncounter(blob: BlobAnimal, other: BlobAnimal, day: number, interaction: ReturnType<typeof blobClash>, attackReceived: number, attackDealt: number) {
  const damage = (interaction.loser === blob.id ? clashDamage / blobTraits(other).nutrientVolume : 0) + attackReceived
  blob.energy -= damage
  injure(blob, damage)
  const previous = blob.lastEncounter
  if (previous?.day === day && (previous.damage > damage
    || (previous.damage === damage && previous.attackDealt > attackDealt)
    || (previous.damage === damage && previous.attackDealt === attackDealt && previous.compatibility <= interaction.compatibility))) return
  blob.lastEncounter = { other: other.id, day, compatibility: interaction.compatibility, damage, attackReceived, attackDealt }
}

const eraDays = 500

export function compactWorld(world: World) {
  const cutoff = world.day - eraDays
  if (cutoff < 0 || world.day % 20 !== 0) return
  const anchors = new Map<string, Entity>()
  for (const id in world.entities) {
    const entity = world.entities[id]
    if (entity.died === null || entity.died > cutoff) continue
    const era = Math.floor(entity.born / eraDays)
    const key = `${era}:${entity.species}:${entity.kind === 'flora' ? 'asexual' : entity.sex}`
    const oldest = anchors.get(key)
    if (!oldest || entity.born < oldest.born || (entity.born === oldest.born && entity.id < oldest.id)) {
      anchors.set(key, entity)
    }
  }
  const keep = new Set([...world.active, ...Object.keys(world.corpses).map(Number),
    ...[...anchors.values()].map((entity) => entity.id)])
  for (const id in world.entities) {
    const entity = world.entities[id]
    if (entity.died !== null && entity.died <= cutoff && !keep.has(entity.id)) {
      delete world.entities[entity.id]
      world.removedEntityIds?.push(entity.id)
    }
  }
  const relevantZones = new Set(world.nutrients.zones.map((zone) => zone.id))
  world.interventions = world.interventions.filter((event) => {
    const nutrient = event.text.match(/(?:zona de nutrientes|se fusionaron en la zona) (\d+)/)
    const split = event.text.match(/se dividió en las zonas ([\d, ]+)/)
    return split ? split[1].split(', ').some((id) => relevantZones.has(Number(id)))
      : !nutrient || relevantZones.has(Number(nutrient[1]))
  })
}

function advanceDay(world: World) {
  world.day++
  if (world.scenario === 'primordial') {
    advancePrimordial(world)
    recordSample(world)
    compactWorld(world)
    return
  }
  const conditions = fromZones((zone) => conditionAt(world, zone))
  const land = { animals: [] as Animal[], plants: [] as Plant[] }
  const sea = { animals: [] as Animal[], plants: [] as Plant[] }
  const groups = { land, sea }
  for (const id of world.active) {
    const entity = { ...world.entities[id] }
    world.entities[id] = entity
    const group = groups[species[entity.species].habitat]
    if (entity.kind === 'flora') {
      updatePlant(world, entity, conditions[entity.zone])
      group.plants.push(entity)
    } else {
      entity.traveledTodayKm = 0
      group.animals.push(entity)
    }
  }
  for (const habitat of ['land', 'sea'] as const) {
    const { animals, plants } = groups[habitat]
    for (const animal of animals) {
      if (animal.died !== null) continue
      feed(world, animal, animals, plants, conditions[animal.zone])
      if (animal.energy <= 0 || animal.vitals?.health === 0) die(world, animal, 'agotamiento')
      else if (ageOf(world, animal) > species[animal.species].lifespan + gene(animal, 0) * 46) die(world, animal, 'vejez')
    }
    reproduceAnimals(world, animals, habitat)
    reproducePlants(world, plants, conditions, habitat)
  }
  world.active = world.active.filter((id) => world.entities[id].died === null)
  if (world.scenario === 'evolution' && world.day % 12 === 0) {
    trackSpecies(world, world.active.flatMap((id) => {
      const entity = world.entities[id]
      return entity.kind === 'fauna' ? [entity] : []
    }))
  }
  recordSample(world)
  compactWorld(world)
}

export function advanceWorld(world: World, days: number): World {
  const next = copyWorld(world)
  for (let day = 0; day < days; day++) advanceDay(next)
  return next
}

export function setClimate(world: World, zone: ZoneId, patch: Partial<Climate>): World {
  const next = copyWorld(world)
  const climate = world.climate[zone]
  const updated = {
    rain: zone === 'ocean' ? climate.rain : clamp(patch.rain ?? climate.rain, 0, 100),
    temperature: clamp(patch.temperature ?? climate.temperature, 6, 43),
  }
  if (climate.rain === updated.rain && climate.temperature === updated.temperature) return world
  next.climate = { ...world.climate, [zone]: updated }
  const weather = updated.temperature + ' °C' + (zone === 'ocean' ? '' : ' y ' + updated.rain + ' % de lluvia')
  const region = world.scenario === 'primordial' ? 'El océano primordial' : zones[zone].name
  log(next, 'ambiente', region + ' quedó a ' + weather + '.', zone)
  return next
}

export function setCrossing(world: World, open: boolean): World {
  if (world.scenario === 'primordial' || world.crossingOpen === open) return world
  const next = copyWorld(world)
  next.crossingOpen = open
  if (!open) {
    for (const id of next.active) {
      const entity = next.entities[id]
      if (entity.kind !== 'fauna' || species[entity.species].habitat === 'sea') continue
      if (onLand(entity.x, entity.y)) {
        if (entity.destination) next.entities[id] = { ...entity, destination: null }
        continue
      }
      const destination = entity.x > (crossing.west + crossing.east) / 2 ? 'island' : 'valley'
      next.entities[id] = { ...entity, destination }
    }
    recordSample(next)
  }
  log(next, 'ambiente', open ? 'Se abrió el paso del bajío.' : 'Se cerró el paso del bajío.')
  return next
}

export function setMutationRate(world: World, rate: number): World {
  const bounded = clamp(rate, 0, 1)
  if (world.mutationRate === bounded) return world
  const next = copyWorld(world)
  next.mutationRate = bounded
  log(next, 'ambiente', 'La probabilidad de mutación quedó en ' + (bounded * 100).toLocaleString('es') + ' % por alelo.')
  return next
}

export function setBodyMutation(world: World, enabled: boolean): World {
  if (world.scenario !== 'primordial' || world.bodyMutationEnabled === enabled) return world
  const next = copyWorld(world)
  next.bodyMutationEnabled = enabled
  log(next, 'ambiente', enabled ? 'Se activaron las mutaciones anatómicas de los Blobs.' : 'Se desactivaron las mutaciones anatómicas de los Blobs.')
  return next
}

export function setAllele(world: World, id: number, strand: 0 | 1, locus: number, value: number): World {
  const entity = world.entities[id]
  if (!entity || entity.died !== null || !Number.isInteger(locus) || locus < 0 || locus >= entity.genome[strand].length) return world
  if (!Number.isFinite(value)) return world
  const bounded = isOpenBlobAllele(entity.species, locus) ? Math.max(0, value) : clamp(value, 0, 1)
  if (entity.genome[strand][locus] === bounded) return world
  const genome: Pair = [...entity.genome]
  genome[strand] = [...genome[strand]]
  genome[strand][locus] = bounded
  const edits: Organism['edits'] = [...entity.edits]
  edits[strand] = [...new Set([...edits[strand], locus])]
  const next = copyWorld(world)
  const edited = { ...entity, genome, edits }
  if (isBlob(edited)) edited.energy = Math.min(edited.energy, blobTraits(edited).capacity)
  next.entities[id] = edited
  log(next, 'población', 'Se modificó un alelo de ' + entityLabel(entity) + ' para ' + species[entity.species].genes[locus].toLowerCase() + '.', entity.zone, id, true)
  recordSample(next)
  return next
}

export function introduce(world: World, id: SpeciesId, zone: ZoneId, count: number): World {
  if (world.scenario === 'primordial') return world
  const { habitat, kind, maturity } = species[id]
  if (!scenarioSpecies[world.scenario].includes(id) || habitat !== zones[zone].habitat) return world
  const occupied = world.active.filter((entityId) => {
    const entity = world.entities[entityId]
    return entity.kind === kind && species[entity.species].habitat === habitat
  }).length
  const island = zones[zone].island
  const localOccupied = isBasal(id) && habitat === 'land'
    ? world.active.filter((entityId) => world.entities[entityId].kind === 'fauna' && zones[world.entities[entityId].zone].island === island).length
    : 0
  const localAvailable = isBasal(id) && habitat === 'land' ? landFaunaLimit(island) - localOccupied : Infinity
  const available = Math.max(0, Math.min(Math.floor(count), habitatCapacity(world, habitat, kind) - occupied, localAvailable))
  if (!available) return world
  const next = copyWorld(world)
  for (let index = 0; index < available; index++) {
    addEntity(next, id, positionIn(next, zone, id), founderGenome(next, id), maturity + 3)
  }
  log(next, 'población', 'Se introdujeron ' + available + ' individuos de ' + species[id].name.toLowerCase() + '.', zone, undefined, true)
  recordSample(next)
  return next
}
