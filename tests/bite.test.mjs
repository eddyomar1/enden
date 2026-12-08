import assert from 'node:assert/strict'
import test from 'node:test'
import { advanceWorld, createWorld } from '../.test-build/world.js'
import { biteTraits, maxClutchSize } from '../.test-build/bite.js'
import { blobRegion, initialPatchAt, initialPatchMotion, patchRadiusKm, patchStrength, primordialPatches } from '../.test-build/blob.js'
import { destinationAt, distanceKm } from '../.test-build/geography.js'
import { PRIMORDIAL_RADIUS_KM, primordialIslands, primordialTerrainHeight, SHORELINE, soupRegion } from '../.test-build/terrain.js'

function isolate(world, individuals, corpses = {}, history = []) {
  return {
    ...world,
    active: individuals.map(({ id }) => id),
    entities: Object.fromEntries([...history, ...individuals].map((entity) => [entity.id, entity])),
    corpses,
  }
}

function founders() {
  const world = createWorld(42061, 'primordial')
  const fauna = Object.values(world.entities)
  const adult = (sex) => ({
    ...fauna.find((entity) => entity.bite?.stage === 'larva' && entity.sex === sex),
    born: -200,
    lastReproduced: -18,
    bite: { stage: 'adult', maturedOn: 0, flightHours: 0, fed: false },
  })
  return {
    world,
    blob: fauna.find((entity) => entity.species === 'blob'),
    male: adult('male'),
    female: adult('female'),
    bit: fauna.find((entity) => entity.bite?.stage === 'larva'),
  }
}

test('un Bit fundador es vulnerable en su costa y se convierte en Bite al día 200', () => {
  const { world, blob, bit } = founders()
  const larva = { ...bit, x: soupRegion.x, y: soupRegion.y, bite: { stage: 'larva', driftTo: soupRegion } }
  const hunter = { ...blob, x: larva.x, y: larva.y, energy: 45 }
  const coastalHunter = { ...hunter, x: bit.x, y: bit.y }
  const firstMeal = advanceWorld(isolate(world, [coastalHunter, bit]), 1)
  assert.equal(firstMeal.entities[bit.id].died, 1)
  assert.equal(firstMeal.entities[blob.id].contact.id, bit.id)
  assert(!firstMeal.corpses[bit.id])

  const day199 = advanceWorld(isolate(world, [larva]), 199)
  assert.equal(day199.entities[bit.id].bite.stage, 'larva')
  const day200 = advanceWorld({ ...day199, active: [hunter.id, bit.id], entities: { ...day199.entities, [hunter.id]: { ...hunter, born: 195 } } }, 1)
  assert.equal(day200.entities[bit.id].bite.stage, 'adult')
  assert.equal(biteTraits(day200.entities[bit.id]).flightHours, 7)
  assert.equal(day200.entities[bit.id].died, null)
  assert.equal(day199.entities[bit.id].bite.stage, 'larva')

  const vulnerable = { ...larva, bite: { ...larva.bite, mortalityProgress: 0.999 } }
  const loss = advanceWorld(isolate(world, [vulnerable]), 200)
  assert.equal(loss.entities[bit.id].died, 199)
  assert.equal(loss.entities[bit.id].bite.stage, 'larva')
})

test('un Bit resiste el frío polar hasta que completa la metamorfosis', () => {
  const { world, bit } = founders()
  const polarWater = { x: 100, y: 1 }
  const larva = { ...bit, ...polarWater, energy: 8, bite: { stage: 'larva', driftTo: polarWater } }
  const day199 = advanceWorld(isolate(world, [larva]), 199)
  assert.equal(day199.entities[bit.id].died, null)
  assert.equal(day199.entities[bit.id].energy, 8)
  const day200 = advanceWorld(day199, 1)
  assert.equal(day200.entities[bit.id].bite.stage, 'adult')
  assert.equal(day200.entities[bit.id].died, 200)
  assert(day200.events.some((event) => event.entity === bit.id && event.text.includes('exposición al frío')))
})

test('la adhesión mata en el día diez y reserva el cadáver durante cinco días', () => {
  const { world, blob, male } = founders()
  const host = { ...blob, x: soupRegion.x, y: soupRegion.y }
  const predator = { ...male, x: host.x, y: host.y, bite: {
    ...male.bite, activity: { kind: 'attached', host: host.id, since: 0 },
  } }
  const day9 = advanceWorld(isolate(world, [host, predator]), 9)
  assert.equal(day9.entities[host.id].died, null)
  const day10 = advanceWorld(day9, 1)
  assert.equal(day10.entities[host.id].died, 10)
  assert.equal(day10.corpses[host.id].reservedBy, predator.id)
  const day14 = advanceWorld(day10, 4)
  assert.equal(day14.corpses[host.id].reservedBy, predator.id)
  const day15 = advanceWorld(day14, 1)
  assert.equal(day15.corpses[host.id], undefined)
  assert.equal(day15.entities[predator.id].bite.fed, true)

  const premature = advanceWorld(isolate(world, [{ ...host, born: -220 }, predator]), 1)
  assert.equal(premature.entities[host.id].died, 1)
  assert.equal(premature.entities[predator.id].bite.activity.since, 1)
  assert.equal(advanceWorld(premature, 5).corpses[host.id], undefined)
})

test('un Bite reserva cadáveres encontrados y su propio cadáver puede alimentar a un Blob', () => {
  const { world, blob, male } = founders()
  const body = { ...blob, x: soupRegion.x, y: soupRegion.y, died: 0 }
  const scavenger = { ...male, x: body.x, y: body.y }
  const day1 = advanceWorld(isolate(world, [scavenger], { [body.id]: { id: body.id, expires: 100, eaters: [] } }, [body]), 1)
  assert.equal(day1.corpses[body.id].reservedBy, scavenger.id)
  assert.equal(day1.entities[scavenger.id].bite.activity.since, 1)
  assert.equal(advanceWorld(day1, 5).corpses[body.id], undefined)

  const rival = Object.values(world.entities).find((entity) => entity.species === 'blob' && entity.id !== body.id)
  const hungryRival = { ...rival, x: body.x, y: body.y, energy: 50 }
  const guarded = advanceWorld({
    ...day1, active: [...day1.active, rival.id], entities: { ...day1.entities, [rival.id]: hungryRival },
  }, 1)
  assert.deepEqual(guarded.corpses[body.id].eaters, [])
  assert.equal(guarded.corpses[body.id].reservedBy, scavenger.id)

  const biteBody = { ...scavenger, died: 0 }
  const hungry = { ...blob, x: biteBody.x, y: biteBody.y, energy: 50 }
  const ate = advanceWorld(isolate(world, [hungry], { [biteBody.id]: { id: biteBody.id, expires: 100, eaters: [] } }, [biteBody]), 1)
  assert.deepEqual(ate.corpses[biteBody.id].eaters, [hungry.id])
  assert(ate.entities[hungry.id].physiology.tolerances.biteCorpse)
})

test('la puesta sexual deposita entre una y diez larvas en las costas de las islas', () => {
  const { world, blob, male, female } = founders()
  const nest = destinationAt(soupRegion, Math.PI, 120, PRIMORDIAL_RADIUS_KM)
  const host = { ...blob, x: soupRegion.x, y: soupRegion.y }
  const ready = (parent) => ({ ...parent, ...nest, energy: 100, bite: { ...parent.bite, fed: true } })
  const parents = [ready(male), ready(female)]
  const sizes = new Set()
  const offspring = [world.rng, 2000, 4000, 6000, 8000, 10000].flatMap((rng) => {
    const start = isolate({ ...world, mutationRate: 1, rng }, [host, ...parents])
    const next = advanceWorld(start, 12)
    const clutch = Object.values(next.entities).filter((entity) => entity.bite?.stage === 'larva')
    assert(clutch.length >= 1 && clutch.length <= maxClutchSize)
    sizes.add(clutch.length)
    for (const bit of clutch) {
      assert(primordialTerrainHeight(bit.x, bit.y) <= SHORELINE)
      assert(primordialIslands.some((island) => distanceKm(bit, island, PRIMORDIAL_RADIUS_KM) < 24))
      assert.deepEqual(bit.parents, [female.id, male.id])
      assert(bit.sex === 'male' || bit.sex === 'female')
      assert.deepEqual(bit.mutations, [[0, 1, 2], [0, 1, 2]])
    }
    return clutch
  })
  assert(sizes.size > 1)
  assert(offspring.some((bit) => biteTraits(bit).maturityDays !== 200))
  assert(offspring.some((bit) => biteTraits(bit).nestDistanceKm > 100))
  assert(offspring.some((bit) => biteTraits(bit).flightHours !== 7))

  const unpaired = advanceWorld(isolate(world, [host, ready(female)]), 1)
  assert.equal(unpaired.nextId, world.nextId)

  const rival = Object.values(world.entities).find((entity) => entity.species === 'blob' && entity.id !== host.id)
  const opposite = destinationAt(host, 0, Math.PI * PRIMORDIAL_RADIUS_KM, PRIMORDIAL_RADIUS_KM)
  const layingAdult = ready(female)
  const waiting = advanceWorld(isolate(world, [host, { ...rival, ...opposite }, ...parents]), 1)
  assert.equal(waiting.nextId, world.nextId)
  assert.equal(waiting.entities[layingAdult.id].bite.fed, true)
  assert.equal(waiting.entities[layingAdult.id].bite.nestSearchFailed, true)
  const fallback = advanceWorld(waiting, 12)
  assert(Object.values(fallback.entities).some((entity) => entity.parents?.includes(layingAdult.id)))
})

test('las tres fuentes iniciales desaparecen en los días 100, 200 y 300', () => {
  const banks = primordialPatches.filter((patch) => patch.element === 'biofilm' && !patch.refuge)
  assert.equal(primordialPatches.length, 3)
  assert.deepEqual(banks.map((patch) => patch.endDay), [200, 300])
  const refuges = primordialPatches.filter((patch) => patch.refuge)
  assert.equal(refuges.length, 0)
  assert(primordialPatches.every((patch) => patchStrength(patch, 300) === 0))
  for (const bank of banks) {
    assert.equal(patchStrength(bank, bank.endDay - 100), 1)
    assert(patchRadiusKm(bank, bank.endDay - 1) < patchRadiusKm(bank, bank.endDay - 50))
    assert.equal(patchStrength(bank, bank.endDay), 0)
  }
})

test('cada fuente inicial se desplaza entre 0,5 y 5 km al día con trayectoria fija por semilla', () => {
  for (const patch of primordialPatches) {
    const motion = initialPatchMotion(patch, 42061)
    assert(motion.kmPerDay >= 0.5 && motion.kmPerDay <= 5)
    assert.equal(initialPatchAt(patch, 0, 42061), patch)
    const first = initialPatchAt(patch, 1, 42061)
    const second = initialPatchAt(patch, 2, 42061)
    assert(Math.abs(distanceKm(patch, first, PRIMORDIAL_RADIUS_KM) - motion.kmPerDay) < 1e-8)
    assert(Math.abs(distanceKm(first, second, PRIMORDIAL_RADIUS_KM) - motion.kmPerDay) < 1e-8)
    assert.deepEqual(first, initialPatchAt(patch, 1, 42061))
  }
  assert.notDeepEqual(initialPatchAt(primordialPatches[0], 1, 42061), initialPatchAt(primordialPatches[0], 1, 42062))
  assert.equal(blobRegion(initialPatchAt(primordialPatches[0], 50, 42061), 50, 42061), 'Sopa')
  assert.equal(blobRegion(initialPatchAt(primordialPatches[0], 100, 42061), 100, 42061), 'Océano primordial')
})
