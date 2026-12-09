import { injure, reactionFactor, senses, stats, updateVitals } from './vitals.ts'
import { blobTraits, breedingCosts, patchRadiusKm, primordialPatches } from './blob.ts'
import { nutrientZoneRadius } from './nutrients.ts'
import { bearingTo, destinationAt, distanceKm, latitudeSeparationKm } from './geography.ts'
import { species } from './species.ts'
import { equatorialArchipelago, islandTerrainHeight, PRIMORDIAL_RADIUS_KM, primordialIslands, primordialTerrainHeight, SHORELINE, soupRegion } from './terrain.ts'
import type { IslandShape, Point } from './terrain.ts'
import { coldTolerance, polarColdDamage } from './polar.ts'
import { individualMassKg } from './scale.ts'
import { primordialInitialConditions } from './initialConditions.ts'
import { addEntity, ageOf, depositCorpseNutrients, die, entityLabel, founderGenome, gene, inheritFromPair, isBlob, isGuardingGestation, log, random } from './world.ts'
import type { Animal, BlobAnimal, Entity, World } from './world.ts'

export const attachmentDays = 10
export const feedingDays = 5
export const maxClutchSize = 10
export const coastalRestDays = 50
export const bitColor = '#f3d686'

type BiteActivity =
  | { kind: 'attached'; host: number; since: number }
  | { kind: 'feeding'; corpse: number; since: number }

type Adult = {
  stage: 'adult'
  maturedOn: number
  flightHours: number
  fed: boolean
  activity?: BiteActivity
  mate?: number
  nest?: Point
  nextNestSearch?: number
  nestSearchFailed?: boolean
  coast?: { target: Point; until?: number }
}

export type BiteState = { stage: 'larva'; driftTo: Point; mortalityProgress?: number } | Adult
export type Bite = Animal & { species: 'bite'; bite: BiteState }
type AdultBite = Bite & { bite: Adult }

const flightKmPerEnergy = 5
const flightSpeed = species.bite.movement.kmPerHour
const maximumClutchPopulation = 360
export const fallbackNestFraction = 0.30
const distance = (a: Point, b: Point) => distanceKm(a, b, PRIMORDIAL_RADIUS_KM)
const antipodeKm = Math.PI * PRIMORDIAL_RADIUS_KM

export function isBite(entity: Entity): entity is Bite {
  return entity.kind === 'fauna' && entity.species === 'bite' && entity.bite !== undefined
}

export function isCoastalBite(bite: Bite, day: number) {
  return bite.bite.stage === 'adult' && bite.bite.coast?.until !== undefined && day <= bite.bite.coast.until
}

function isAdult(entity: Entity): entity is AdultBite {
  return isBite(entity) && entity.bite.stage === 'adult'
}

export function biteTraits(bite: Bite) {
  return {
    maturityDays: Math.round(primordialInitialConditions.bites.maturityDays + 30 * (gene(bite, 0) - 0.5)),
    nestDistanceKm: Math.max(100, 75 + 50 * gene(bite, 1)),
    flightHours: 6 + 16 * gene(bite, 2),
  }
}

function currentKmPerDay(bit: Bite) {
  return 1.6 + (bit.id % 10) * 0.18
}

function nurseryDays(bite: Bite) {
  return Math.floor(biteTraits(bite).maturityDays * 0.60)
}

export function biteMobility(bite: Bite, age: number, day: number) {
  if (bite.bite.stage === 'larva') {
    const drift = age < nurseryDays(bite) ? 0 : currentKmPerDay(bite)
    return { kmPerDay: drift, kmPerHour: drift / 24 }
  }
  if (bite.bite.activity || isCoastalBite(bite, day)) return { kmPerDay: 0, kmPerHour: 0 }
  return { kmPerDay: flightSpeed * stats(bite).speed * biteTraits(bite).flightHours, kmPerHour: flightSpeed * stats(bite).speed }
}

function addBite(world: World, point: Point, birth: ReturnType<typeof founderGenome>, state: BiteState, age = 0): Bite {
  const animal = addEntity(world, 'bite', point, birth, age) as Animal
  return Object.assign(animal, { species: 'bite' as const, bite: state })
}

function larvalState(world: World, driftTo: Point): BiteState {
  const roll = random(world)
  const mortalityChance = primordialInitialConditions.bites.larvalMortalityChance
  return { stage: 'larva', driftTo, mortalityProgress: roll < mortalityChance ? roll / mortalityChance : undefined }
}

export function seedBites(world: World) {
  const initial = primordialInitialConditions.bites
  const founderLarvae = initial.initialLarvae
  const offsets = coastalSitesByIsland.map((sites) => Math.floor(random(world) * sites.length))
  const islandCount = coastalSitesByIsland.length
  for (let index = 0; index < founderLarvae; index++) {
    const islandIndex = index % islandCount
    const sites = coastalSitesByIsland[islandIndex]
    const cohortSize = Math.ceil((founderLarvae - islandIndex) / islandCount)
    const cohortIndex = Math.floor(index / islandCount)
    const siteIndex = (offsets[islandIndex] + Math.floor(cohortIndex * sites.length / cohortSize)) % sites.length
    const birth = founderGenome(world, 'bite', {
      genomeBaseline: initial.genomeBaseline, genomeVariation: 0, vitalGenes: initial.vitalGenes,
    })
    const larva = addBite(world, sites[siteIndex], birth, larvalState(world, { x: soupRegion.x, y: soupRegion.y }))
    larva.sex = random(world) < initial.femaleShare ? 'female' : 'male'
  }
  for (let index = 0; index < initial.initialAdults; index++) {
    const sites = coastalSitesByIsland[index % islandCount]
    const site = sites[Math.floor(random(world) * sites.length)]
    const birth = founderGenome(world, 'bite', {
      genomeBaseline: initial.genomeBaseline, genomeVariation: 0, vitalGenes: initial.vitalGenes,
    })
    const adult = addBite(world, site, birth, { stage: 'adult', maturedOn: 0, flightHours: 0, fed: false })
    adult.sex = random(world) < initial.femaleShare ? 'female' : 'male'
  }
  log(world, 'ambiente', `${founderLarvae} Bits larvarios y ${initial.initialAdults} Bites adultos aparecieron en las costas de las islas.`)
}

function moveTowards(bite: Bite, target: Point, budget: number) {
  const separation = distance(bite, target)
  const travel = Math.min(separation, budget)
  if (travel === 0) return
  const heading = bearingTo(bite, target)
  const point = travel === separation ? target : destinationAt(bite, heading, travel, PRIMORDIAL_RADIUS_KM)
  bite.x = point.x
  bite.y = point.y
  bite.heading = heading
  bite.traveledTodayKm += travel
  bite.traveledTotalKm += travel
}

export function advanceBits(world: World, bites: Bite[]) {
  for (const bite of bites) {
    bite.traveledTodayKm = 0
    if (bite.bite.stage !== 'larva') {
      bite.bite.flightHours = 0
      continue
    }
    updateVitals(bite, 0.1, 0.2)
    const age = ageOf(world, bite)
    const maturity = biteTraits(bite).maturityDays
    const mortalityProgress = bite.bite.mortalityProgress
    if (mortalityProgress !== undefined && age >= 1 + Math.floor(mortalityProgress * (maturity - 1))) {
      die(world, bite, 'mortalidad larvaria')
      continue
    }
    if (age >= maturity) {
      bite.bite = { stage: 'adult', maturedOn: world.day, flightHours: 0, fed: false }
      log(world, 'interacción', `${entityLabel(bite)} completó la metamorfosis y se convirtió en Bite.`, undefined, bite.id)
      continue
    }
    if (age >= nurseryDays(bite)) {
      const previous = { x: bite.x, y: bite.y }
      const heading = bite.heading
      const traveled = bite.traveledTotalKm
      moveTowards(bite, bite.bite.driftTo, currentKmPerDay(bite))
      const crowded = bites.some((other) => other.id !== bite.id && other.died === null
        && other.bite.stage === 'larva' && distance(bite, other) < 100)
      if (crowded) {
        bite.x = previous.x; bite.y = previous.y; bite.heading = heading
        bite.traveledTodayKm = 0; bite.traveledTotalKm = traveled
      }
    }
  }
}

function defendGestation(world: World, blob: BlobAnimal, bite: AdultBite) {
  if (random(world) >= 0.5) return false
  bite.energy = 0
  die(world, bite, `la defensa de la gestación de ${entityLabel(blob)}`)
  return true
}

function fly(world: World, bite: AdultBite, target: Point, blobs: BlobAnimal[]) {
  const speed = flightSpeed * stats(bite).speed
  const hours = biteTraits(bite).flightHours - bite.bite.flightHours
  const origin = { x: bite.x, y: bite.y }
  const before = bite.traveledTodayKm
  moveTowards(bite, target, Math.min(hours * speed, Math.max(0, bite.energy - 1) * flightKmPerEnergy))
  const flown = bite.traveledTodayKm - before
  bite.bite.flightHours += flown / speed
  bite.energy -= flown / flightKmPerEnergy
  for (const blob of blobs) {
    if (blob.died !== null || blob.cryptobiosis || latitudeSeparationKm(origin, blob, PRIMORDIAL_RADIUS_KM) > flown + 0.22) continue
    const { biteCounterChance, biteCounterDamage } = blobTraits(blob)
    const guarding = isGuardingGestation(world, blob)
    if (!guarding && (flown === 0 || biteCounterChance === 0)) continue
    const angle = distance(origin, blob) / PRIMORDIAL_RADIUS_KM
    if (angle * PRIMORDIAL_RADIUS_KM > flown + 0.22) continue
    const offset = bearingTo(origin, blob) - bite.heading
    const along = Math.atan2(Math.sin(angle) * Math.cos(offset), Math.cos(angle)) * PRIMORDIAL_RADIUS_KM
    const nearestPoint = destinationAt(origin, bite.heading, Math.max(0, Math.min(flown, along)), PRIMORDIAL_RADIUS_KM)
    if (distance(nearestPoint, blob) > 0.22) continue
    if (guarding) {
      if (defendGestation(world, blob, bite)) break
      continue
    }
    if (flown === 0 || biteCounterChance === 0 || random(world) >= biteCounterChance) continue
    bite.energy -= biteCounterDamage
    injure(bite, biteCounterDamage)
    log(world, 'interacción', `${entityLabel(blob)} hirió al Bite ${entityLabel(bite)} durante su vuelo.`, undefined, bite.id)
    if (bite.energy <= 0 || bite.vitals?.health === 0) die(world, bite, `un contraataque de ${entityLabel(blob)}`)
    break
  }
}

function nearest<T extends Point>(from: Point, candidates: Iterable<T>, range = Infinity) {
  let chosen: T | undefined
  for (const candidate of candidates) {
    if (latitudeSeparationKm(from, candidate, PRIMORDIAL_RADIUS_KM) > range) continue
    const separation = distance(from, candidate)
    if (separation >= range) continue
    range = separation
    chosen = candidate
  }
  return chosen
}

function startFeeding(world: World, bite: AdultBite, body: Entity, since: number) {
  const corpse = world.corpses[body.id]
  if (!corpse || corpse.reservedBy !== undefined) return
  world.corpses[body.id] = { ...corpse, reservedBy: bite.id }
  bite.bite.activity = { kind: 'feeding', corpse: body.id, since }
  bite.contact = { kind: 'hunt', id: body.id, day: world.day }
  log(world, 'interacción', `${entityLabel(bite)} reservó el cadáver de ${entityLabel(body)} para comer durante cinco días.`, undefined, bite.id)
}

function followMeal(world: World, bite: AdultBite, activity: BiteActivity) {
  if (activity.kind === 'feeding') {
    const corpse = world.corpses[activity.corpse]
    if (corpse?.reservedBy !== bite.id) {
      delete bite.bite.activity
      return
    }
    bite.energy = Math.min(100 * stats(bite).stamina, bite.energy + 20)
    updateVitals(bite, 0.5, 0.3, 0)
    if (world.day - activity.since < feedingDays) return
    delete world.corpses[corpse.id]
    depositCorpseNutrients(world, world.entities[corpse.id])
    delete bite.bite.activity
    bite.bite.fed = true
    log(world, 'interacción', `${entityLabel(bite)} terminó de comer a ${entityLabel(world.entities[corpse.id])} y ya puede buscar una puesta.`, undefined, bite.id)
    return
  }

  const host = world.entities[activity.host] as BlobAnimal
  moveTowards(bite, host, Infinity)
  if (host.died === null && isGuardingGestation(world, host) && defendGestation(world, host, bite)) return
  if (host.died === null && world.day - activity.since >= attachmentDays) {
    die(world, host, `un ataque de ${entityLabel(bite)} tras diez días adherido`)
  } else if (host.died === null) {
    const drained = Math.min(2.5, Math.max(0, host.energy - 1))
    host.energy -= drained
    bite.energy = Math.min(100 * stats(bite).stamina, bite.energy + drained)
    updateVitals(bite, drained / 25, 0.15, 0)
  }
  if (host.died !== null) {
    delete bite.bite.activity
    startFeeding(world, bite, host, host.died)
  }
}

function hunt(world: World, bite: AdultBite, blobs: BlobAnimal[], occupied: Set<number>, attachmentChance: number) {
  const carcasses = Object.values(world.corpses).flatMap(({ id, reservedBy }) => {
    const entity = world.entities[id]
    return reservedBy === undefined && entity.species === 'blob' ? [entity] : []
  })
  const target = nearest(bite, carcasses, senses(bite, 10).smell)
    ?? nearest(bite, blobs.filter((blob) => blob.died === null && !blob.cryptobiosis && !occupied.has(blob.id)), senses(bite, 6).vision)
  if (!target) {
    const heading = bite.heading + (random(world) - 0.5) * 1.4
    fly(world, bite, destinationAt(bite, heading, 3, PRIMORDIAL_RADIUS_KM), blobs)
    return
  }
  fly(world, bite, target, blobs)
  if (distance(bite, target) > 0.065 || bite.energy <= 0) return
  if (target.died !== null) {
    startFeeding(world, bite, target, world.day)
    return
  }
  const shelter = primordialPatches.some((patch) => patch.refuge && distance(target, patch) < patchRadiusKm(patch, world.day))
    || world.nutrients.zones.some((zone) => distance(target, zone) < nutrientZoneRadius(zone, world.day))
  if (!isBlob(target) || random(world) >= attachmentChance * reactionFactor(bite) * (shelter ? 0.12 : 1)) return
  if (random(world) < blobTraits(target).biteEscapeChance * stats(target).timidity / stats(target).reaction) {
    log(world, 'interacción', `${entityLabel(target)} esquivó el ataque del Bite ${entityLabel(bite)}.`, undefined, target.id)
    return
  }
  occupied.add(target.id)
  bite.bite.activity = { kind: 'attached', host: target.id, since: world.day }
  bite.contact = { kind: 'hunt', id: target.id, day: world.day }
  target.contact = { kind: 'preyed', id: bite.id, day: world.day }
  log(world, 'interacción', `${entityLabel(bite)} se adhirió a ${entityLabel(target)}.`, undefined, bite.id)
}

function canLayAt(point: Point, blobs: BlobAnimal[], bites: Bite[], separation: number, bitSeparation = 100) {
  return blobs.every((blob) => blob.died !== null || distance(point, blob) >= separation)
    && bites.every((bite) => bite.died !== null || bite.bite.stage !== 'larva' || distance(point, bite) >= bitSeparation)
}

function nearestNest(bite: AdultBite, blobs: BlobAnimal[], bites: Bite[], separation: number, bitSeparation = 100) {
  let nest: Point | undefined
  let closest = Infinity
  for (const point of coastalWaters) {
    if (!canLayAt(point, blobs, bites, separation, bitSeparation)) continue
    const candidateDistance = distance(bite, point)
    if (candidateDistance >= closest) continue
    nest = point
    closest = candidateDistance
  }
  return nest
}

function bestSpacedLarvaSite(origin: Point, blobs: BlobAnimal[], bites: Bite[]) {
  let best: Point | undefined
  let bestDistance = -Infinity
  let fallback: Point | undefined
  let fallbackDistance = -Infinity
  let bestOverall: Point | undefined
  let bestOverallDistance = -Infinity
  const livingBlobs = blobs.filter((blob) => blob.died === null)
  const livingBits = bites.filter((other) => other.died === null && other.bite.stage === 'larva')
  for (const point of coastalWaters) {
    const nearestBit = livingBits.reduce((closest, other) => Math.min(closest, distance(point, other)), antipodeKm)
    if (nearestBit > bestOverallDistance) { bestOverallDistance = nearestBit; bestOverall = point }
    const awayFromBlobs = livingBlobs.every((blob) => distance(point, blob) >= 100)
    if (awayFromBlobs && nearestBit > fallbackDistance) { fallbackDistance = nearestBit; fallback = point }
    if (awayFromBlobs && nearestBit >= 100) return point
    if (awayFromBlobs && nearestBit > bestDistance) { bestDistance = nearestBit; best = point }
  }
  return best ?? fallback ?? bestOverall ?? { x: origin.x, y: origin.y }
}

function readyToLay(bite: AdultBite, day: number) {
  return bite.died === null && bite.sex !== 'asexual' && !bite.bite.activity && !bite.bite.coast && bite.bite.fed && bite.energy > breedingCosts[bite.sex] + 5
    && day - bite.lastReproduced >= species.bite.breedingInterval
}

function clearMating(bite: AdultBite, mate?: AdultBite) {
  delete bite.bite.mate
  delete bite.bite.nest
  delete bite.bite.nestSearchFailed
  delete bite.bite.nextNestSearch
  if (mate?.bite.mate === bite.id) delete mate.bite.mate
}

// Sample points in the water just beyond each island's shoreline.
function sampleCoastalWater(island: IslandShape) {
  return Array.from({ length: 48 }, (_, ray) => {
    const heading = ray * Math.PI * 2 / 48
    let land = 0
    let sea = 24
    for (let iteration = 0; iteration < 14; iteration++) {
      const midpoint = (land + sea) / 2
      const sample = destinationAt(island, heading, midpoint, PRIMORDIAL_RADIUS_KM)
      if (islandTerrainHeight(sample.x, sample.y, island) > SHORELINE) land = midpoint
      else sea = midpoint
    }
    return destinationAt(island, heading, sea + 0.35, PRIMORDIAL_RADIUS_KM)
  }).filter(({ x, y }) => primordialTerrainHeight(x, y) <= SHORELINE)
}

const coastalSitesByIsland = primordialIslands.map(sampleCoastalWater)
const coastalWaters = [...coastalSitesByIsland.flat(), ...equatorialArchipelago.islands.flatMap(sampleCoastalWater)]
const isCoastalWater = (point: Point) => coastalWaters.some((coast) => distance(point, coast) < 0.01)

function coldDamage(world: World, bite: Bite) {
  return polarColdDamage(bite, world.day, coldTolerance(individualMassKg(world, bite), false))
}

function layClutch(world: World, bite: AdultBite, mate: AdultBite, blobs: BlobAnimal[], bites: Bite[], count: number) {
  const livingBlob = nearest(bite, blobs.filter((blob) => blob.died === null))
  const driftTo = livingBlob ? { x: livingBlob.x, y: livingBlob.y } : { x: soupRegion.x, y: soupRegion.y }
  const larvae: Bite[] = []
  for (let index = 0; index < count; index++) {
    const birth = inheritFromPair(world, bite, mate)
    const existingBits = [...bites, ...larvae]
    const nest = bite.bite.nest ?? bite
    const placement = index === 0 ? { x: nest.x, y: nest.y } : bestSpacedLarvaSite(nest, blobs, existingBits)
    const larva = addBite(world, placement, birth, larvalState(world, driftTo))
    larvae.push(larva)
  }
  if (!larvae.length) return
  for (const parent of [bite, mate]) {
    parent.energy -= breedingCosts[parent.sex]
    parent.lastReproduced = world.day
    parent.bite.fed = false
    const target = nearest(parent, coastalWaters)
    if (target) parent.bite.coast = { target }
  }
  clearMating(bite, mate)
  log(world, 'nacimiento', `${entityLabel(bite)} puso ${count} ${count === 1 ? 'Bit' : 'Bits'} por reproducción sexual.`, undefined, larvae[0].id)
}

export function advanceBites(world: World, bites: Bite[], blobs: BlobAnimal[]) {
  const adults = bites.filter(isAdult)
  const preyAbundance = blobs.filter((blob) => blob.died === null && !blob.cryptobiosis).length
  const attachmentChance = 0.08 * Math.min(1, Math.max(0.03, (preyAbundance / 110) ** 2))
  const byId = new Map(adults.map((bite) => [bite.id, bite]))
  const occupied = new Set<number>()
  let living = bites.filter((bite) => bite.died === null).length

  // Resolve ongoing meals before assigning free hosts and carcasses.
  for (const bite of adults) {
    if (bite.died !== null) continue
    const cold = coldDamage(world, bite)
    const killedByCold = cold > 0 && bite.energy <= cold
    const resting = isCoastalBite(bite, world.day)
    injure(bite, cold)
    updateVitals(bite, 0, resting ? 0.25 : 0.07)
    bite.energy -= cold + (resting ? 0.2 : 0.75) * stats(bite).metabolism
    if (resting && cold === 0) bite.energy = Math.min(100 * stats(bite).stamina, bite.energy + 0.35)
    const activity = bite.bite.activity
    if (world.day - bite.bite.maturedOn >= species.bite.lifespan || bite.energy <= 0 || bite.vitals?.health === 0) {
      if (activity?.kind === 'feeding') {
        const corpse = world.corpses[activity.corpse]
        if (corpse?.reservedBy === bite.id) world.corpses[corpse.id] = { ...corpse, reservedBy: undefined }
      }
      const mate = bite.bite.mate === undefined ? undefined : byId.get(bite.bite.mate)
      clearMating(bite, mate)
      die(world, bite, killedByCold || bite.vitals?.health === 0 ? 'exposición al frío' : bite.energy <= 0 ? 'agotamiento' : 'vejez')
      living--
      continue
    }
    if (activity) followMeal(world, bite, activity)
    if (bite.died !== null) living--
    else if (bite.bite.activity?.kind === 'attached') occupied.add(bite.bite.activity.host)
  }

  for (const bite of adults) {
    if (bite.died !== null || bite.bite.activity) continue
    const coast = bite.bite.coast
    if (coast?.until !== undefined && world.day > coast.until) {
      delete bite.bite.coast
    } else if (coast) {
      if (coast.until === undefined) {
        fly(world, bite, coast.target, blobs)
        if (bite.died !== null) living--
        else if (distance(bite, coast.target) <= 1e-6) {
          bite.bite.coast = { ...coast, until: world.day + coastalRestDays }
          log(world, 'interacción', `${entityLabel(bite)} entró al agua junto a una isla. Pasará 50 días expuesto a los Blobs.`, undefined, bite.id)
        }
      }
      continue
    }
    const mate = bite.bite.mate === undefined ? undefined : byId.get(bite.bite.mate)
    if (!readyToLay(bite, world.day) || (mate && !readyToLay(mate, world.day))) {
      clearMating(bite, mate)
      hunt(world, bite, blobs, occupied, attachmentChance)
      continue
    }
    if (bite.sex === 'male') {
      if (!mate) {
        const female = nearest(bite, adults.filter((other) => other.sex === 'female' && other.bite.mate === undefined && readyToLay(other, world.day)))
        if (!female) continue
        fly(world, bite, female, blobs)
        if (bite.died !== null || distance(bite, female) > 0.9) continue
        bite.bite.mate = female.id
        female.bite.mate = bite.id
      }
      continue
    }
    if (!mate) continue
    const availableSlots = maximumClutchPopulation - living
    if (availableSlots <= 0) continue

    const preferred = biteTraits(bite).nestDistanceKm
    const separation = bite.bite.nestSearchFailed ? preferred * fallbackNestFraction : preferred
    if (bite.bite.nest && (!isCoastalWater(bite.bite.nest) || !canLayAt(bite.bite.nest, blobs, bites, separation)))
      delete bite.bite.nest
    if (!bite.bite.nest && world.day >= (bite.bite.nextNestSearch ?? 0)) {
      bite.bite.nest = nearestNest(bite, blobs, bites, separation)
      if (!bite.bite.nest) {
        bite.bite.nest = nearestNest(bite, blobs, bites, separation * fallbackNestFraction)
        bite.bite.nestSearchFailed = Boolean(bite.bite.nest)
      }
      if (!bite.bite.nest) {
        bite.bite.nest = nearestNest(bite, blobs, bites, 0, 0)
        bite.bite.nestSearchFailed = Boolean(bite.bite.nest)
      }
      bite.bite.nextNestSearch = world.day + 4
    }
    if (!bite.bite.nest) continue
    fly(world, bite, bite.bite.nest, blobs)
    if (distance(bite, bite.bite.nest) > 1e-6 || !readyToLay(bite, world.day)) continue
    const count = 1 + Math.floor(random(world) * maxClutchSize)
    if (count > availableSlots) continue
    layClutch(world, bite, mate, blobs, bites, count)
    living = bites.filter((candidate) => candidate.died === null).length
  }
}
