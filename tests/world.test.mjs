import assert from 'node:assert/strict'
import test from 'node:test'
import {
  advanceWorld, ageOf, compoundOf, createWorld as createScenario, introduce, mobility, offspringDispersalKm, plantReproductionBoost,
  inheritFromSingle, setAllele, setClimate, setCrossing,
} from '../.test-build/world.js'
import { classicSpecies, species, speciesIds } from '../.test-build/species.js'
import { compatibilityAt, geneticDistance, isolationDistance, phenotype, reproductiveGroups } from '../.test-build/evolution.js'
import { boneLength, buildAnatomy, hasAnatomy } from '../.test-build/anatomy.js'
import { adultSize, individualSize, PLANET_RADIUS_KM } from '../.test-build/scale.js'
import { applyUpdate, createLab, reduce, updateFrom } from '../.test-build/lab.js'
import { bearingTo, destinationAt, distanceKm } from '../.test-build/geography.js'
import { crossingY, foundingRegion, KM_PER_UNIT, longitudeDelta, onLand, wrapLongitude, withinWorld, WORLD_AREA_KM2, WORLD_HEIGHT, WORLD_WIDTH, zones } from '../.test-build/terrain.js'
import { equatorialArchipelago, PRIMORDIAL_AREA_KM2, PRIMORDIAL_RADIUS_KM, primordialIslands, primordialTerrainHeight, SHORELINE, soupRegion } from '../.test-build/terrain.js'
import { blobClash, blobTraits, breedingCosts, createPhysiology, expose, inheritTolerance, primordialPatches, soupNutrients } from '../.test-build/blob.js'

const createWorld = (seed) => createScenario(seed, 'classic')

test('la semilla y las intervenciones determinan la partida, sin depender del tamaño de cada avance', () => {
  const world = createWorld()
  const largerStep = advanceWorld(world, 12)
  const smallerSteps = advanceWorld(advanceWorld(createWorld(), 7), 5)
  assert.deepEqual(largerStep, smallerSteps)
  assert.equal(world.day, 0)
  assert.equal(world.history.at(-1).day, 0)
  assert.notDeepEqual(largerStep, advanceWorld(createWorld(907), 12))
})

test('la fauna hereda de una pareja y la flora de una sola planta', () => {
  const world = advanceWorld(createWorld(), 20)
  const offspring = Object.values(world.entities).filter((entity) => entity.parents)
  assert(offspring.some((entity) => entity.kind === 'flora'))
  assert(offspring.some((entity) => entity.kind === 'fauna'))
  for (const child of offspring) {
    assert(child.generation > 1)
    assert.equal(child.parents.length, child.kind === 'fauna' ? 2 : 1)
    if (child.kind === 'fauna') {
      assert.equal(world.entities[child.parents[0]].sex, 'female')
      assert.equal(world.entities[child.parents[1]].sex, 'male')
      assert(['female', 'male'].includes(child.sex))
    }
    child.genome.forEach((chromosome, strand) => {
      const parent = world.entities[child.parents[child.kind === 'fauna' ? strand : 0]]
      assert.equal(child.species, parent.species)
      assert(child.born > parent.born)
      chromosome.forEach((allele, locus) => {
        assert(allele >= 0 && allele <= 1)
        if (!child.mutations[strand].includes(locus)) {
          if (child.kind === 'flora') assert.equal(allele, parent.genome[strand][locus])
          else assert(parent.genome.some((inherited) => inherited[locus] === allele))
        }
      })
    })
  }
})

test('la mordida cambia el estado químico del animal y la defensa de la planta', () => {
  const initial = createWorld()
  const world = advanceWorld(initial, 1)
  const animal = Object.values(world.entities).find((entity) => {
    return entity.kind === 'fauna' && entity.contact?.day === world.day && entity.contact.dose > 0
      && world.entities[entity.contact.id].contact?.id === entity.id
  })
  assert(animal)
  const plant = world.entities[animal.contact.id]
  assert.equal(plant.species, 'heather')
  assert(animal.load > 0)
  assert(plant.defense > 0)
  assert(compoundOf(plant) > compoundOf({ ...plant, defense: 0 }))
  assert(plant.biomass < initial.entities[plant.id].biomass)
})

test('una visita compatible impulsa temporalmente el brote de una planta aislada', () => {
  const initial = createWorld()
  const visited = advanceWorld(initial, 1)
  const plantsWithVisits = Object.values(visited.entities).filter((entity) => entity.lastFacilitation)
  for (const habitat of ['land', 'sea']) {
    const plant = plantsWithVisits.find((entity) => species[entity.species].habitat === habitat)
    assert(plant)
    const visitor = visited.entities[plant.lastFacilitation.animalId]
    assert.equal(visitor.species, species[plant.species].facilitator)
    assert(distanceKm(plant, visitor) <= 0.032)
    const days = habitat === 'land' ? 10 : 14
    assert.deepEqual(plantReproductionBoost(visited, plant), { days, multiplier: 2 })
    assert.deepEqual(plantReproductionBoost({ ...visited, day: visited.day + days }, plant), { days: 0, multiplier: 1 })
  }

  const heather = Object.values(initial.entities).find((entity) => entity.species === 'heather')
  const deer = Object.values(initial.entities).find((entity) => entity.species === 'deer')
  const parent = { ...heather, x: foundingRegion.x, y: foundingRegion.y, born: -60, lastReproduced: -50, biomass: 1 }
  // The first draw for this seed lies between the base and boosted probabilities.
  const isolated = { ...initial, rng: 2350, active: [parent.id], entities: { [parent.id]: parent }, mutationRate: 0 }
  const boosted = { ...isolated, entities: { [parent.id]: { ...parent, lastFacilitation: { animalId: deer.id, day: 0 } } } }
  assert.equal(advanceWorld(isolated, 1).active.length, 1)
  const next = advanceWorld(boosted, 1)
  const child = next.entities[next.active[1]]
  assert.deepEqual(child.parents, [parent.id])
  assert.deepEqual(child.genome, parent.genome)
  assert.equal(child.lastFacilitation, null)
  assert(advanceWorld(isolated, 30).active.length > 1)
})

test('una sequía local produce una trayectoria distinta y aísla la rama de referencia', () => {
  const start = createWorld()
  const dry = setClimate(start, 'valley', { rain: 12, temperature: 34 })
  const reference = advanceWorld(start, 24)
  const experiment = advanceWorld(dry, 24)
  assert.equal(reference.day, experiment.day)
  assert.equal(start.climate.valley.rain, 64)
  assert.equal(experiment.climate.valley.rain, 12)
  assert.deepEqual(reference.climate.forest, experiment.climate.forest)
  assert(experiment.history.at(-1).zones.valley.heather.count < reference.history.at(-1).zones.valley.heather.count)
  assert.equal(experiment.interventions.at(-1).day, start.day)
  assert.match(experiment.interventions.at(-1).text, /12 % de lluvia/)
})

test('una edición de alelo conserva el genoma de la referencia y registra el cambio', () => {
  const start = createWorld()
  const id = start.active[0]
  const previous = start.entities[id].genome[0][2]
  const edited = setAllele(start, id, 0, 2, 0.98)
  assert.equal(start.entities[id].genome[0][2], previous)
  assert.equal(edited.entities[id].genome[0][2], 0.98)
  assert.deepEqual(edited.entities[id].genome[1], start.entities[id].genome[1])
  assert.deepEqual(edited.entities[id].edits[0], [2])
  assert.equal(edited.interventions.at(-1).entity, id)
  assert.equal(edited.history.length, start.history.length)
})

test('cerrar el paso no teletransporta a los caminantes y pueden terminar la travesía', () => {
  const initial = createWorld()
  const walkerId = initial.active.find((id) => initial.entities[id].species === 'fox')
  const seaId = initial.active.find((id) => initial.entities[id].species === 'turtle')
  const x = 620
  const y = crossingY(x)
  initial.entities[walkerId] = { ...initial.entities[walkerId], x, y, energy: 100, destination: 'island' }
  assert(!onLand(x, y))
  const open = setCrossing(initial, true)
  const closed = setCrossing(open, false)
  assert(!closed.crossingOpen)
  assert.equal(closed.entities[walkerId].x, x)
  assert.equal(closed.entities[walkerId].y, y)
  assert.equal(closed.entities[seaId], open.entities[seaId])
  const advanced = advanceWorld(closed, 1).entities[walkerId]
  assert(advanced.x < x)
  assert(advanced.traveledTodayKm <= mobility({ ...closed, day: closed.day + 1 }, closed.entities[walkerId]).kmPerDay + 1e-8)
})

test('los fundadores se incorporan a la zona elegida sin avanzar el reloj', () => {
  const initial = createWorld()
  const next = introduce(initial, 'hare', 'island', 4)
  assert.equal(next.day, initial.day)
  const introduced = next.active.slice(-4).map((id) => next.entities[id])
  assert(introduced.every((entity) => entity.species === 'hare' && entity.zone === 'island' && entity.parents === null))
  assert.equal(next.history.at(-1).zones.island.hare.count, initial.history.at(-1).zones.island.hare.count + 4)
})

test('el planeta tiene 500 000 km² y tres masas de tierra separadas', () => {
  assert.equal(WORLD_AREA_KM2, 500_000)
  assert(Math.abs(WORLD_WIDTH * WORLD_HEIGHT * KM_PER_UNIT ** 2 - WORLD_AREA_KM2) < 0.00001)

  const spacing = 3
  const land = new Map()
  const columns = WORLD_WIDTH + 1
  const key = (x, y) => y * columns + x
  for (let y = 0; y <= WORLD_HEIGHT; y += spacing) {
    for (let x = 0; x <= WORLD_WIDTH; x += spacing) {
      if (onLand(x, y)) land.set(key(x, y), [x, y])
    }
  }
  let islands = 0
  while (land.size) {
    const [origin, point] = land.entries().next().value
    const queue = [point]
    land.delete(origin)
    for (const [x, y] of queue) {
      for (const [nx, ny] of [[x + spacing, y], [x - spacing, y], [x, y + spacing], [x, y - spacing]]) {
        if (withinWorld(nx, ny) && land.delete(key(nx, ny))) queue.push([nx, ny])
      }
    }
    islands++
  }
  assert.equal(islands, 3)
})

test('las trece especies comienzan en su hábitat y la introducción respeta tierra y mar', () => {
  const world = createWorld()
  const sample = world.history.at(-1)
  assert.equal(classicSpecies.length, 13)
  assert(classicSpecies.every((id) => sample.all[id].count > 0))
  for (const id of world.active) {
    const entity = world.entities[id]
    assert(withinWorld(entity.x, entity.y))
    assert(distanceKm(entity, foundingRegion) <= foundingRegion.radiusKm)
    assert.equal(onLand(entity.x, entity.y), species[entity.species].habitat === 'land')
  }
  assert.equal(introduce(world, 'turtle', 'nacre', 2), world)
  assert.equal(introduce(world, 'fox', 'ocean', 2), world)
  const next = introduce(world, 'turtle', 'ocean', 2)
  assert.equal(next.history.at(-1).zones.ocean.turtle.count, sample.zones.ocean.turtle.count + 2)
})

test('la simulación registra depredación entre zorro y lince, y caza y herbivoría marinas', () => {
  const world = advanceWorld(createWorld(), 82)
  const organisms = Object.values(world.entities)
  assert(organisms.some((entity) => entity.species === 'fox' && entity.contact?.kind === 'preyed'
    && world.entities[entity.contact.id].species === 'lynx'))
  assert(organisms.some((entity) => entity.species === 'surgeon' && entity.contact?.kind === 'preyed'
    && ['grouper', 'shark'].includes(world.entities[entity.contact.id].species)))
  assert(organisms.some((entity) => entity.kind === 'flora' && species[entity.species].habitat === 'sea'
    && entity.contact?.kind === 'grazing'))
})


test('la escala esférica y las referencias corporales cubren todas las especies', () => {
  assert(Math.abs(4 * Math.PI * PLANET_RADIUS_KM ** 2 - WORLD_AREA_KM2) < 0.001)
  assert.equal(wrapLongitude(-2), WORLD_WIDTH - 2)
  assert.equal(longitudeDelta(WORLD_WIDTH - 2, 3), 5)
  assert.equal(longitudeDelta(3, WORLD_WIDTH - 2), -5)
  assert(speciesIds.every((id) => adultSize[id].massKg > 0 && adultSize[id].lengthM > 0))
  const world = createWorld()
  const specimen = world.entities[world.active[0]]
  const newborn = { ...specimen, born: world.day }
  assert(individualSize(world, newborn).massKg < individualSize(world, specimen).massKg)
})

test('las actualizaciones del worker reconstruyen el mundo y la referencia conserva su día', () => {
  const world = advanceWorld(createWorld(), 20)
  const start = { world, reference: null, forkDay: null, release: null }
  const initial = applyUpdate(structuredClone(updateFrom(start)), undefined)
  assert.deepEqual(initial, world)
  const fork = reduce(start, { type: 'fork' })
  const next = reduce(fork, { type: 'advance', days: 3 })
  const delta = structuredClone(updateFrom(next, fork))
  assert(delta.entities.length < Object.keys(next.world.entities).length)
  assert.deepEqual(applyUpdate(delta, initial), next.world)
  assert.equal(delta.reference.history[0].day, next.world.day)
})


test('el presupuesto diario limita los desplazamientos sobre la esfera y la colonia se dispersa', () => {
  const start = createWorld()
  let world = start
  for (let day = 0; day < 21; day++) {
    const next = advanceWorld(world, 1)
    const movementDay = { ...world, day: next.day }
    for (const id of world.active) {
      const prior = world.entities[id]
      const entity = next.entities[id]
      if (entity.kind === 'flora') {
        assert.equal(entity.x, prior.x)
        assert.equal(entity.y, prior.y)
        continue
      }
      assert(entity.traveledTodayKm <= mobility(movementDay, prior).kmPerDay + 1e-8)
      assert(Math.abs(distanceKm(prior, entity) - entity.traveledTodayKm) < 1e-8)
      assert(Math.abs(entity.traveledTotalKm - prior.traveledTotalKm - entity.traveledTodayKm) < 1e-8)
    }
    world = next
  }
  assert(world.active.some((id) => distanceKm(world.entities[id], foundingRegion) > foundingRegion.radiusKm))
  const offspring = Object.values(world.entities).filter((entity) => entity.kind === 'flora' && entity.parents)
  assert(offspring.some((entity) => distanceKm(entity, world.entities[entity.parents[0]]) > 0))
  assert(offspring.every((entity) => {
    const parent = world.entities[entity.parents[0]]
    return distanceKm(entity, parent) <= offspringDispersalKm(parent) * 4 + 1e-8
  }))
})

test('las rutas esféricas cruzan el meridiano y mantienen la distancia solicitada', () => {
  const start = { x: WORLD_WIDTH - 1, y: WORLD_HEIGHT / 2 }
  const destination = destinationAt(start, Math.PI / 2, 12)
  assert(destination.x < 20)
  assert(Math.abs(distanceKm(start, destination) - 12) < 1e-7)
  assert(Math.abs(bearingTo(start, destination) - Math.PI / 2) < 1e-7)
})

test('Orígenes parte de tres tipos simples y la herencia modifica la forma y la conducta', () => {
  const start = createScenario()
  const animals = start.active.map((id) => start.entities[id]).filter((entity) => entity.kind === 'fauna')
  assert.deepEqual([...new Set(animals.map((animal) => animal.species))], ['crawler', 'swimmer', 'axial'])
  assert(animals.some((animal) => animal.species === 'crawler' && animal.zone === 'island'))
  assert(animals.some((animal) => animal.species === 'crawler' && animal.zone === 'valley'))
  assert.deepEqual(Object.keys(start.lineages), ['crawler', 'swimmer', 'axial'])
  assert.equal(animals[0].genome[0].length, 10)
  assert.notEqual(animals[0].genome[0][9], setAllele(start, animals[0].id, 0, 9, 1).entities[animals[0].id].genome[0][9])

  const next = advanceWorld(start, 24)
  const children = Object.values(next.entities).filter((entity) => entity.kind === 'fauna' && entity.parents)
  assert(children.length > 0)
  assert(children.some((child) => child.mutations.some((loci) => loci.length)))
  for (const child of children) {
    const [mother, father] = child.parents.map((id) => next.entities[id])
    assert(geneticDistance(mother, father) < isolationDistance)
    assert.equal(child.genome[0].length, species[child.species].genes.length)
  }
  const [sample] = animals
  const alternate = { ...sample, genome: [Array(10).fill(0.9), Array(10).fill(0.9)] }
  assert.notEqual(phenotype(sample).appendages, phenotype(alternate).appendages)
  assert.notEqual(phenotype(sample).color, phenotype(alternate).color)
  assert.notEqual(phenotype(sample).diet, phenotype(alternate).diet)
})

test('la distancia genética impide cruces y una separación sostenida se registra como especie', () => {
  const start = createScenario()
  const founders = start.active.map((id) => start.entities[id]).filter((entity) => entity.species === 'crawler').slice(0, 12)
  const isolated = founders.map((founder, index) => {
    const signal = index < 6 ? 0.13 : 0.88
    const chromosome = [...founder.genome[0].slice(0, 8), signal, 1 - signal]
    return { ...founder, x: zones.valley.x, y: zones.valley.y, zone: 'valley', born: -21, energy: 100,
      sex: index % 2 ? 'female' : 'male', generation: 3, genome: [chromosome, [...chromosome]] }
  })
  const distant = geneticDistance(isolated[1], isolated[6])
  assert(distant >= isolationDistance)
  assert.equal(compatibilityAt(distant), 0)
  const close = geneticDistance(isolated[1], isolated[0])
  assert(compatibilityAt(close) > 0.8)
  assert.deepEqual(reproductiveGroups(isolated).map((group) => group.length), [6, 6])
  const midpoint = isolated[0].genome[0].map((value, index) => (value + isolated[6].genome[0][index]) / 2)
  const bridge = [...isolated.slice(0, 2), ...isolated.slice(6, 8), ...[0.30, 0.50, 0.70].map((signal, index) => {
    const genome = midpoint.map((value, locus) => locus === 8 ? signal : locus === 9 ? 1 - signal : value)
    return { ...isolated[0], id: 10001 + index, sex: index === 1 ? 'male' : 'female', genome: [genome, genome] }
  })]
  assert.equal(reproductiveGroups(bridge).length, 1)

  const pair = [isolated[1], isolated[6]]
  const build = (animals) => ({ ...start, mutationRate: 0, active: animals.map((animal) => animal.id),
    entities: Object.fromEntries(animals.map((animal) => [animal.id, animal])) })
  assert.equal(advanceWorld(build(pair), 36).nextId, start.nextId)

  const pending = advanceWorld(build(isolated), 24)
  assert.equal(Object.keys(pending.lineages).length, 3)
  assert(pending.pendingSplits.length > 0)
  const settled = advanceWorld(pending, 12)
  const split = settled.lineages['E-01']
  assert.equal(split.parent, 'crawler')
  assert.equal(split.day, 36)
  assert(settled.history.at(-1).lineages[split.id] >= 5)
  assert(settled.interventions.some((event) => event.kind === 'especiación'))
})

test('el Axial desarrolla un esqueleto a escala a partir de alelos heredados y mutaciones', () => {
  const start = createScenario()
  const axials = start.active.map((id) => start.entities[id]).filter(hasAnatomy)
  assert(axials.every((animal) => animal.zone === 'nacre' && animal.genome[0].length === 16))
  const averageLength = axials.reduce((sum, animal) => sum + individualSize(start, animal).lengthM * 100, 0) / axials.length
  assert(Math.abs(averageLength - 10) < 1)
  const origin = axials[0]
  const mild = setAllele(setAllele(start, origin.id, 0, 10, 0), origin.id, 1, 10, 0).entities[origin.id]
  const segmented = setAllele(setAllele(start, origin.id, 0, 10, 1), origin.id, 1, 10, 1).entities[origin.id]
  const shortSpine = buildAnatomy(mild, 10)
  const longSpine = buildAnatomy(segmented, 10)
  assert.equal(shortSpine.vertebrae, 5)
  assert.equal(longSpine.vertebrae, 11)
  assert(longSpine.bones.every((bone) => Number.isFinite(boneLength(bone)) && boneLength(bone) > 0 && bone.radius > 0))
  assert.equal(longSpine.skin.at(-1).center.x - longSpine.skin[0].center.x, 10)
  assert(longSpine.bones.some((bone) => bone.region === 'limbs'))

  const next = advanceWorld(start, 35)
  const juveniles = Object.values(next.entities).filter((entity) => hasAnatomy(entity) && entity.parents)
  assert(juveniles.length > 8)
  let mutations = 0
  for (const juvenile of juveniles) {
    juvenile.genome.forEach((chromosome, strand) => {
      const parent = next.entities[juvenile.parents[strand]]
      for (let locus = 10; locus < chromosome.length; locus++) {
        if (juvenile.mutations[strand].includes(locus)) mutations++
        else assert(parent.genome.some((inherited) => inherited[locus] === chromosome[locus]))
      }
    })
  }
  assert(mutations > 0 && mutations < juveniles.length * 12 * 0.2)
})

test('el archipiélago ecuatorial suma cerca de 100 km² de tierra y tiene canales entre las islas', () => {
  const { islands, y: equator } = equatorialArchipelago
  const west = Math.floor(Math.min(...islands.map((island) => island.x - island.extent)))
  const east = Math.ceil(Math.max(...islands.map((island) => island.x + island.extent)))
  const north = Math.floor(Math.min(...islands.map((island) => island.y - island.extent)))
  const south = Math.ceil(Math.max(...islands.map((island) => island.y + island.extent)))
  let landCells = 0
  for (let x = west; x < east; x++) {
    for (let y = north; y < south; y++) {
      if (primordialTerrainHeight(x + 0.5, y + 0.5) > SHORELINE) landCells++
    }
  }
  const area = landCells * PRIMORDIAL_AREA_KM2 / (WORLD_WIDTH * WORLD_HEIGHT)
  assert(Math.abs(area - 100) <= 5, `Área estimada: ${area} km²`)
  for (let index = 1; index < islands.length; index++) {
    const channel = (islands[index - 1].x + islands[index].x) / 2
    assert(primordialTerrainHeight(channel, equator) <= SHORELINE)
  }
})

test('La Sopa arranca con 500 a 1500 Blobs y 300 Bits en las costas', () => {
  const { world } = createLab()
  assert.equal(world.scenario, 'primordial')
  assert.equal(PRIMORDIAL_AREA_KM2, 30_000)
  assert(Math.abs(4 * Math.PI * PRIMORDIAL_RADIUS_KM ** 2 - PRIMORDIAL_AREA_KM2) < 1e-9)
  const founders = world.active.map((id) => world.entities[id]).filter((entity) => entity.species === 'blob')
  assert(founders.length >= 500 && founders.length <= 1500)
  for (const blob of founders) {
    assert.equal(blob.physiology.tolerances.soup.value, 100)
    assert.equal(blob.physiology.tolerances.biofilm.value, 70)
  }
  const bites = Object.values(world.entities).filter((entity) => entity.species === 'bite')
  assert.equal(bites.length, 300)
  assert(bites.every((bite) => bite.bite.stage === 'larva' && primordialTerrainHeight(bite.x, bite.y) <= SHORELINE))
  const groups = ['female', 'male']
  assert(Math.abs(groups.map((sex) => founders.filter((blob) => blob.sex === sex).length).reduce((a, b) => a - b)) <= 1)
  assert.deepEqual(groups.map((sex) => bites.filter((bite) => bite.sex === sex).length), [150, 150])
  const coastalCounts = primordialIslands.map((island) => bites.filter((bite) =>
    distanceKm(bite, island, PRIMORDIAL_RADIUS_KM) < 24).length)
  assert.deepEqual(coastalCounts, [100, 100, 100])
  const coastalPoints = (seed) => Object.values(createScenario(seed, 'primordial').entities)
    .filter((entity) => entity.species === 'bite').map(({ x, y }) => ({ x, y }))
  assert.deepEqual(coastalPoints(world.seed), bites.map(({ x, y }) => ({ x, y })))
  assert.notDeepEqual(coastalPoints(world.seed + 1), coastalPoints(world.seed))
  for (const patch of primordialPatches.filter(({ element, refuge }) => !refuge && (element === 'soup' || element === 'biofilm'))) {
    const local = founders.filter((blob) => distanceKm(blob, patch, PRIMORDIAL_RADIUS_KM) <= patch.radiusKm)
    assert(groups.every((mode) => local.some((blob) => blob.sex === mode)))
  }
  const model = buildAnatomy(founders[0], 8)
  assert.equal(model.bones.length, 2)
  assert.deepEqual(model.connectors.map((entry) => entry.tissue), ['joint', 'ligament'])
  assert.notDeepEqual(model.bones[1].points, buildAnatomy(founders[0], 8, 1).bones[1].points)
  const firstDay = advanceWorld(world, 1)
  assert(founders.some((founder) => (firstDay.entities[founder.id].driftedTodayKm ?? 0) > 0))
  for (const founder of founders) {
    const moved = firstDay.entities[founder.id]
    assert(distanceKm(founder, moved, PRIMORDIAL_RADIUS_KM) <= moved.traveledTodayKm + (moved.driftedTodayKm ?? 0) + 1e-8)
    assert((moved.driftedTodayKm ?? 0) <= 5.5)
  }
  assert(soupNutrients(99) > 0)
  assert.equal(soupNutrients(100), 0)
  assert.equal(soupNutrients(120), 0)
  const after = advanceWorld(world, 105)
  assert(after.active.some((id) => after.entities[id].physiology?.tolerances.biofilm))
  assert(after.interventions.some((entry) => entry.day === 100 && /agotaron/.test(entry.text)))
  assert(Object.values(after.entities).every((entity) => (entity.physiology?.tolerances.soup?.lastDay ?? -1) < 100))
})

test('la tolerancia es individual, sube una vez por día de contacto y reduce el daño', () => {
  const outcomes = Array.from({ length: 32 }, (_, index) => expose(createPhysiology(42, index + 1), 'salt', 1, 8))
  assert.deepEqual([...new Set(outcomes.map((entry) => entry.physiology.tolerances.salt.value))].sort(), [0, 1])
  const first = outcomes.find((entry) => entry.damage === 8)
  assert.equal(expose(first.physiology, 'salt', 1, 8).physiology, first.physiology)
  const later = expose(first.physiology, 'salt', 4, 8)
  assert.deepEqual(later.physiology.tolerances.salt, { value: 0.25, days: 2, lastDay: 4, lastDamage: 7.98 })
  const other = outcomes.find((entry) => entry.physiology.tolerances.salt.value === 1)
  const child = inheritTolerance(createPhysiology(42, 99), later.physiology, other.physiology)
  assert.deepEqual(child.tolerances.salt, { value: 0.625, days: 0, lastDay: null, lastDamage: 0 })
  assert.equal(expose(child, 'salt', 7, 8).damage, 7.95)
  const nearMax = { ...child, tolerances: { salt: { value: 99.875, days: 1, lastDay: 6, lastDamage: 0 } } }
  assert.equal(expose(nearMax, 'salt', 7, 8).damage, 0)
  assert.equal(expose(nearMax, 'salt', 7, 8).physiology.tolerances.salt.value, 100)
  assert.equal(inheritTolerance(child, later.physiology).tolerances.salt.value, 0.25)
  assert.equal(child.tolerances.vent, undefined)
})

test('la gestación dura diez días y los progenitores pagan su coste al reproducirse', () => {
  const { world } = createLab()
  const adults = ['female', 'male'].map((sex, index) => {
    const adult = Object.values(world.entities).find((entry) => entry.sex === sex)
    const salt = { value: (index + 1) / 4, days: 0, lastDay: null, lastDamage: 0 }
    return { ...adult, x: soupRegion.x, y: soupRegion.y, energy: blobTraits(adult).capacity, lastReproduced: -19,
      physiology: { ...adult.physiology, tolerances: { salt } } }
  })
  const active = adults.map((entry) => entry.id)
  const entities = (cooldown) => Object.fromEntries(adults.map((entry) => [entry.id, { ...entry, lastReproduced: cooldown }]))
  let checked = false
  for (let rng = 1; rng < 120; rng++) {
    const experiment = advanceWorld({ ...world, active, entities: entities(-19), rng }, 1)
    const pregnancy = experiment.entities[active[0]].gestation
    if (!pregnancy) continue
    assert.equal(experiment.nextId, world.nextId)
    assert.equal(pregnancy.due, 11)
    assert(pregnancy.offspring.length >= 2 && pregnancy.offspring.length <= 8)
    assert.equal(experiment.entities[active[1]].guardingMother, active[0])
    const mother = experiment.entities[active[0]]
    assert.equal(mobility(experiment, mother).kmPerDay, mobility(experiment, { ...mother, gestation: undefined }).kmPerDay / 2)
    const control = advanceWorld({ ...world, active, entities: entities(0), rng }, 1)
    for (const adult of adults) {
      const cost = blobTraits(adult).capacity * breedingCosts[adult.sex] / 100
      assert(Math.abs(control.entities[adult.id].energy - experiment.entities[adult.id].energy - cost) < 1e-9)
    }
    const beforeBirth = advanceWorld(experiment, 9)
    assert(beforeBirth.entities[active[0]].gestation)
    const afterBirth = advanceWorld(beforeBirth, 1)
    const litter = Object.values(afterBirth.entities).filter((entry) => entry.parents?.[0] === active[0])
    assert.equal(litter.length, pregnancy.offspring.length)
    assert(litter.every((entry) => entry.born === 11))
    const sexual = litter[0]
    assert.deepEqual(sexual.parents, active.slice(0, 2))
    const inheritedSalt = active.slice(0, 2).reduce((sum, id) => sum + afterBirth.entities[id].physiology.tolerances.salt.value, 0) / 2
    assert.equal(sexual.physiology.tolerances.salt.value, inheritedSalt)
    assert(litter.every((entry) => entry.sex === 'female' || entry.sex === 'male'))
    checked = true
    break
  }
  assert(checked)
})

test('diez cadáveres de Blob activan la reproducción y las crías esperan en criptobiosis hasta tocar nutrientes', () => {
  const initial = createScenario(42061, 'primordial')
  const founders = initial.active.map((id) => initial.entities[id]).filter((entity) => entity.species === 'blob')
  const female = founders.find((entity) => entity.sex === 'female')
  const male = founders.find((entity) => entity.sex === 'male')
  const adults = [female, male].map((adult) => ({ ...adult, ...soupRegion, born: -100, lastReproduced: -100,
    energy: blobTraits(adult).capacity * 2, territoryCenter: soupRegion }))
  const [mother, father] = adults
  const corpseEntities = Array.from({ length: 10 }, (_, index) => ({ ...mother, id: initial.nextId + index,
    died: 0, born: -100, x: soupRegion.x, y: soupRegion.y }))
  const corpses = Object.fromEntries(corpseEntities.map((body) => [body.id, { id: body.id, expires: 100, eaters: [] }]))
  const world = { ...initial, nextId: initial.nextId + corpseEntities.length, active: adults.map(({ id }) => id),
    entities: Object.fromEntries([...adults, ...corpseEntities].map((entity) => [entity.id, entity])), corpses }
  const started = advanceWorld(world, 1)
  assert(started.entities[mother.id].gestation, JSON.stringify({ sex: started.entities[mother.id].sex,
    died: started.entities[mother.id].died, energy: started.entities[mother.id].energy,
    active: started.active, scenario: started.scenario, corpses: Object.keys(started.corpses).length,
    events: started.events.slice(-8) }))
  assert.equal(started.entities[mother.id].gestation.due, 11)
  const afterBirth = advanceWorld(started, 10)
  const litter = Object.values(afterBirth.entities).filter((entity) => entity.parents?.[0] === mother.id)
  assert(litter.length >= 2 && litter.length <= 8)
  assert(litter.every((child) => child.cryptobiosis))
  assert(litter.every((child) => afterBirth.entities[child.id].born === 11))
  const child = litter[0]
  const day = afterBirth.day + 1
  const zone = { id: 999, x: child.x, y: child.y, initial: 100, remaining: 100, expires: day + 100,
    radiusKm: 3, driftKmPerDay: 0, lastMovedDay: day }
  const nutrientWorld = { ...afterBirth, active: [child.id],
    entities: { ...afterBirth.entities, [child.id]: { ...child } },
    nutrients: { ...afterBirth.nutrients, zones: [zone], nextId: 1000 } }
  const awakenedWorld = advanceWorld(nutrientWorld, 1)
  const awakened = awakenedWorld.entities[child.id]
  assert.equal(awakened.cryptobiosis, false)
  assert.equal(awakened.cryptobiosisSince, undefined)
  assert.equal(ageOf(awakenedWorld, awakened), 0)
})

test('el contacto entre Blobs es inocuo por encima del 69 % y causa 15 de daño al menos fuerte en los demás casos', () => {
  const { world } = createLab()
  const [a, b] = world.active.map((id) => world.entities[id])
  const clone = (blob, genes) => ({ ...blob, x: 670, y: 180, energy: 80, heading: 0, lastReproduced: 0, genome: [genes, [...genes]] })
  const weak = { ...clone(a, [0, 0.5, 0, 0.5, 0.5]), sex: 'female' }
  const strong = { ...clone(b, [1, 0.5, 1, 0.5, 0.5]), sex: 'male' }
  assert.deepEqual(blobClash(clone(a, Array(5).fill(0.2)), clone(b, Array(5).fill(0.51))), { compatibility: 69, loser: a.id })
  assert.deepEqual(blobClash(clone(a, Array(5).fill(0.2)), clone(b, Array(5).fill(0.50))), { compatibility: 70, loser: null })
  assert.deepEqual(blobClash(clone(a, [0, 0, 1, 1, 0.5]), clone(b, [1, 1, 0, 0, 0.5])), { compatibility: 20, loser: null })

  const active = [weak.id, strong.id]
  const pair = { ...world, active, entities: { [weak.id]: weak, [strong.id]: strong } }
  let day
  for (let rng = 1; rng < 40; rng++) {
    day = advanceWorld({ ...pair, rng }, 1)
    if (day.entities[weak.id].lastEncounter) break
  }
  assert.equal(day.entities[weak.id].lastEncounter.damage, 15)
  assert.equal(day.entities[strong.id].lastEncounter.damage, 0)
  assert(Math.abs(day.entities[weak.id].energy - (80 - 3.7375 - 15 - 0.5 * day.entities[weak.id].traveledTodayKm)) < 1e-9)
  assert(Math.abs(day.entities[strong.id].energy - (80 - 4.4125 - 0.5 * day.entities[strong.id].traveledTodayKm)) < 1e-9)
})

test('los cadáveres se crean al morir y caducan exactamente cien días después', () => {
  const { world } = createLab()
  const id = world.active[0]
  const old = { ...world.entities[id], born: -220 }
  const dayOne = advanceWorld({ ...world, active: [id], entities: { [id]: old } }, 1)
  assert.equal(dayOne.entities[id].died, 1)
  assert.deepEqual(dayOne.corpses[id], { id, expires: 101, eaters: [] })
  const dayHundred = advanceWorld(dayOne, 99)
  assert(dayHundred.corpses[id])
  const expired = advanceWorld(dayHundred, 1)
  assert.equal(expired.corpses[id], undefined)
  assert.equal(expired.entities[id].died, 1)
})

test('comer aporta 20 de energía, aplica la tolerancia y agota el cadáver tras cinco Blobs distintos', () => {
  const { world } = createLab()
  const place = { x: 670, y: 180 }
  const dead = { ...world.entities[world.active[0]], ...place, died: 0 }
  const blobs = world.active.slice(1, 7).map((id, index) => {
    const individual = world.entities[id]
    const genes = [0.5, 0.5, 0.5, 0.5, 0.5]
    return { ...individual, ...place, lastReproduced: 0, energy: 50, heading: 0, genome: [genes, [...genes]],
      physiology: { ...individual.physiology, tolerances: { corpse: { value: index === 0 ? 80 : 100, days: 0, lastDay: null, lastDamage: 0 } } } }
  })
  const [first, ...others] = blobs
  const start = { ...world, active: [first.id], entities: Object.fromEntries([dead, ...blobs].map((entry) => [entry.id, entry])),
    corpses: { [dead.id]: { id: dead.id, expires: 100, eaters: [] } } }
  const ate = advanceWorld(start, 1)
  assert.deepEqual(ate.corpses[dead.id].eaters, [first.id])
  assert.deepEqual(start.corpses[dead.id].eaters, [])
  assert(Math.abs(ate.entities[first.id].physiology.tolerances.corpse.lastDamage - 2.16) < 1e-9)
  assert(Math.abs(ate.entities[first.id].energy - (50 - blobTraits(first).maintenance + 20 - 2.16)) < 1e-9)
  const repeat = advanceWorld(ate, 1)
  assert.deepEqual(repeat.corpses[dead.id].eaters, [first.id])
  const final = advanceWorld({ ...repeat, active: [first.id, ...others.map((blob) => blob.id)] }, 1)
  assert.equal(final.corpses[dead.id], undefined)
  assert.equal(others.filter((blob) => final.entities[blob.id].physiology.tolerances.corpse.days === 1).length, 4)
  assert(others.every((blob) => final.entities[blob.id].physiology.tolerances.corpse.lastDamage === 0))
})

test('los rasgos anatómicos del Blob superan el 100 % por edición y herencia', () => {
  const { world } = createLab()
  const id = world.active[0]
  const base = world.entities[id]
  const editPair = (state, locus, value) => setAllele(setAllele(state, id, 0, locus, value), id, 1, locus, value)
  const longWorld = editPair(world, 1, 2)
  const thickWorld = editPair(world, 0, 2)
  const strong = editPair(world, 4, 2).entities[id]
  assert.equal(blobTraits(strong).musclePoints, 200)
  assert(blobTraits(strong).biteCounterDamage > 12)
  const shape = (state) => {
    const blob = state.entities[id]
    const size = individualSize(state, blob)
    return { size, model: buildAnatomy(blob, size.lengthM * 100) }
  }
  const initial = shape(world)
  const longer = shape(longWorld)
  const thicker = shape(thickWorld)
  assert(longer.model.length - longer.model.torsoLength > initial.model.length - initial.model.torsoLength)
  assert(thicker.model.torsoWidth > initial.model.torsoWidth)
  assert(thicker.size.massKg > initial.size.massKg)
  assert.equal(inheritFromSingle({ ...longWorld, mutationRate: 0 }, longWorld.entities[id]).genome[0][1], 2)
  const threshold = editPair(world, 1, 1)
  const births = Array.from({ length: 64 }, (_, rng) =>
    inheritFromSingle({ ...threshold, rng, mutationRate: 1 }, threshold.entities[id]))
  assert(births.some(({ genome }) => genome.some((strand) => strand[1] > 1)))
  assert.equal(setAllele(world, base.id, 0, 2, 2).entities[id].genome[0][2], 1)
})
