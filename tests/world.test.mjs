import assert from 'node:assert/strict'
import test from 'node:test'
import {
  advanceWorld, compoundOf, createWorld, introduce, setAllele, setClimate, setCrossing,
} from '../.test-build/world.js'
import { species, speciesIds } from '../.test-build/species.js'
import { KM_PER_UNIT, onLand, withinWorld, WORLD_AREA_KM2, WORLD_HEIGHT, WORLD_WIDTH } from '../.test-build/terrain.js'

test('la semilla y las intervenciones determinan la partida, sin depender del tamaño de cada avance', () => {
  const world = createWorld()
  const largerStep = advanceWorld(world, 12)
  const smallerSteps = advanceWorld(advanceWorld(createWorld(), 7), 5)
  assert.deepEqual(largerStep, smallerSteps)
  assert.equal(world.day, 18)
  assert.equal(world.history.at(-1).day, 18)
  assert.notDeepEqual(largerStep, advanceWorld(createWorld(907), 12))
})

test('plantas y animales conservan sus progenitores y los alelos heredados', () => {
  const world = createWorld()
  const offspring = Object.values(world.entities).filter((entity) => entity.parents)
  assert(offspring.some((entity) => entity.kind === 'flora'))
  assert(offspring.some((entity) => entity.kind === 'fauna'))
  for (const child of offspring) {
    assert(child.generation > 1)
    child.parents.forEach((parentId, strand) => {
      const parent = world.entities[parentId]
      assert.equal(child.species, parent.species)
      assert(child.born > parent.born)
      child.genome[strand].forEach((allele, locus) => {
        assert(allele >= 0 && allele <= 1)
        if (!child.mutations[strand].includes(locus)) {
          assert(parent.genome.some((chromosome) => chromosome[locus] === allele))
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

test('cerrar el paso devuelve a tierra a los caminantes y conserva los organismos marinos', () => {
  const initial = createWorld()
  const open = advanceWorld(setCrossing(initial, true), 70)
  assert(open.events.some((event) => event.text.includes('cruzó hacia')))
  const closed = setCrossing(open, false)
  assert(!closed.crossingOpen)
  for (const id of closed.active) {
    const entity = closed.entities[id]
    const land = species[entity.species].habitat === 'land'
    assert.equal(onLand(entity.x, entity.y), land)
    if (!land) assert.equal(entity, open.entities[id])
  }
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
  assert.equal(speciesIds.length, 13)
  assert(speciesIds.every((id) => sample.all[id].count > 0))
  for (const id of world.active) {
    const entity = world.entities[id]
    assert(withinWorld(entity.x, entity.y))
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
