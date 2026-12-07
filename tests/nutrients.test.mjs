import assert from 'node:assert/strict'
import test from 'node:test'
import { blobTraits } from '../.test-build/blob.js'
import { advanceNutrientCycle, createNutrientCycle, nutrientZoneRadius, recordDecomposition, spendNutrients } from '../.test-build/nutrients.js'
import { advanceWorld, createWorld } from '../.test-build/world.js'

const site = { x: 670, y: 80 }

test('cada cadáver crea nutrientes al desaparecer, según su especie', () => {
  const world = createWorld(42061, 'primordial')
  const blobId = world.active.find((id) => world.entities[id].species === 'blob')
  const biteId = world.active.find((id) => world.entities[id].species === 'bite')
  assert(blobId && biteId)
  const blob = { ...world.entities[blobId], ...site, died: 0 }
  const bite = { ...world.entities[biteId], x: site.x + 100, y: site.y, died: 0 }
  const start = { ...world, active: [], entities: { [blobId]: blob, [biteId]: bite },
    corpses: { [blobId]: { id: blobId, expires: 1, eaters: [] }, [biteId]: { id: biteId, expires: 1, eaters: [] } } }
  const after = advanceWorld(start, 1)
  assert.equal(after.nutrients.zones.length, 2)
  assert(after.nutrients.zones.some((zone) => zone.initial === blobTraits(blob).capacity))
  assert(after.nutrients.zones.some((zone) => zone.initial === 50))
  assert.equal(Object.keys(after.corpses).length, 0)
})

test('los Blobs consumen una reserva compartida que se contrae y se agota', () => {
  const world = createWorld(42061, 'primordial')
  const id = world.active[0]
  const blob = { ...world.entities[id], ...site, born: 4, lastReproduced: 10, energy: 45 }
  const zone = { ...site, id: 1, initial: 15, remaining: 15, radiusKm: 4, expires: 310 }
  const start = { ...world, day: 10, active: [id], entities: { [id]: blob }, nutrients: { ...world.nutrients, zones: [zone] } }
  const firstMeal = advanceWorld(start, 1)
  const remaining = firstMeal.nutrients.zones[0]
  assert.equal(remaining.remaining, 6)
  assert(nutrientZoneRadius(remaining, 11) < nutrientZoneRadius(zone, 10))
  assert(firstMeal.entities[id].energy > blob.energy)
  const exhausted = advanceWorld(firstMeal, 1)
  assert.equal(exhausted.nutrients.zones.length, 0)
})

test('las zonas en contacto suman su reserva restante más un 10 % y aumentan su radio', () => {
  const cycle = createNutrientCycle()
  const first = recordDecomposition(cycle, site, 1, 50).zone
  spendNutrients(cycle, first.id, 20)
  const merged = recordDecomposition(cycle, { ...site, x: site.x + 0.01 }, 2, 50).zone
  assert.equal(cycle.zones.length, 1)
  assert.equal(merged.initial, 88)
  assert(merged.radiusKm > first.radiusKm)
  recordDecomposition(cycle, { ...site, x: site.x + 100 }, 2, 50)
  assert.equal(cycle.zones.length, 2)
  assert.equal(advanceNutrientCycle(cycle, 302).expired.length, 2)
  assert.equal(cycle.zones.length, 0)
})
