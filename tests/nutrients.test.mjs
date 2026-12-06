import assert from 'node:assert/strict'
import test from 'node:test'
import { advanceNutrientCycle, createNutrientCycle, nutrientZoneRadius, recordDecomposition, spendNutrients } from '../.test-build/nutrients.js'
import { advanceWorld, createWorld } from '../.test-build/world.js'

const site = { x: 670, y: 80 }

test('los cadáveres descompuestos juntos generan alimento 500 días después', () => {
  const world = createWorld(42061, 'primordial')
  const ids = world.active.slice(0, 3)
  const entities = Object.fromEntries(ids.map((id, index) => [id, { ...world.entities[id], ...site, died: 0, x: site.x + index }]))
  const corpses = Object.fromEntries(ids.map((id, index) => [id, { id, expires: 1 + index, eaters: [] }]))
  const start = { ...world, active: [], entities, corpses }
  const before = advanceWorld(start, 502)
  assert.equal(before.nutrients.zones.length, 0)
  assert.equal(before.nutrients.pending[0].opens, 503)
  assert.equal(start.nutrients.pending.length, 0)
  const after = advanceWorld(before, 1)
  assert.equal(after.nutrients.pending.length, 0)
  assert(after.nutrients.zones[0].initial >= 2700 && after.nutrients.zones[0].initial <= 3900)
  assert(after.interventions.some((event) => event.day === 503 && event.text.includes('Apareció la zona')))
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
  assert.equal(start.nutrients.zones[0].remaining, 15)
})

test('los restos lejanos no se agrupan y los depósitos se dispersan incluso sin consumo', () => {
  const cycle = createNutrientCycle()
  recordDecomposition(cycle, site, 1, 900)
  recordDecomposition(cycle, { ...site, x: 100 }, 1, 1000)
  recordDecomposition(cycle, site, 3, 1100)
  assert.equal(cycle.pending.length, 0)
  recordDecomposition(cycle, site, 4, 1200)
  const [area] = advanceNutrientCycle(cycle, 504).activated
  assert.equal(area.initial, 3200)
  assert.equal(nutrientZoneRadius(area, 754), area.radiusKm * Math.sqrt(0.5))
  assert.equal(spendNutrients(cycle, area.id, -1), undefined)
  assert.equal(advanceNutrientCycle(cycle, 804).expired.length, 1)
})
