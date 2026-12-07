import assert from 'node:assert/strict'
import test from 'node:test'
import { blobTraits } from '../.test-build/blob.js'
import { destinationAt, distanceKm } from '../.test-build/geography.js'
import { advanceNutrientCycle, createNutrientCycle, nutrientZoneRadius, recordDecomposition, spendNutrients } from '../.test-build/nutrients.js'
import { PRIMORDIAL_RADIUS_KM } from '../.test-build/terrain.js'
import { advanceWorld, createWorld } from '../.test-build/world.js'

const site = { x: 670, y: 80 }

test('cada cadáver programa su zona 500 días después de desaparecer, según su especie', () => {
  const world = createWorld(42061, 'primordial')
  const blobId = world.active.find((id) => world.entities[id].species === 'blob')
  const biteId = world.active.find((id) => world.entities[id].species === 'bite')
  assert(blobId && biteId)
  const blob = { ...world.entities[blobId], ...site, died: 0 }
  const bite = { ...world.entities[biteId], x: site.x + 100, y: site.y, died: 0 }
  const start = { ...world, active: [], entities: { [blobId]: blob, [biteId]: bite },
    corpses: { [blobId]: { id: blobId, expires: 1, eaters: [] }, [biteId]: { id: biteId, expires: 1, eaters: [] } } }
  const after = advanceWorld(start, 1)
  assert.equal(after.nutrients.zones.length, 0)
  assert.equal(after.nutrients.pending.length, 2)
  assert(after.nutrients.pending.every((deposit) => deposit.opens === 501))
  assert(after.nutrients.pending.some((deposit) => deposit.points === blobTraits(blob).capacity))
  assert(after.nutrients.pending.some((deposit) => deposit.points === 50))
  assert.equal(Object.keys(after.corpses).length, 0)
  const before = advanceWorld(after, 499)
  assert.equal(before.nutrients.zones.length, 0)
  const opened = advanceWorld(before, 1)
  assert.equal(opened.nutrients.zones.length, 2)
  assert.equal(opened.nutrients.pending.length, 0)
  assert(opened.interventions.some((event) => event.day === 501 && event.text.includes('Apareció la zona')))
})

test('los Blobs consumen una reserva compartida que se contrae y se agota', () => {
  const world = createWorld(42061, 'primordial')
  const id = world.active[0]
  const blob = { ...world.entities[id], ...site, born: 4, lastReproduced: 10, energy: 45 }
  const zone = { ...site, id: 1, initial: 15, remaining: 15, radiusKm: 4, expires: 310,
    driftBearing: 0, driftKmPerDay: 0, lastMovedDay: 10 }
  const start = { ...world, day: 10, active: [id], entities: { [id]: blob }, nutrients: { ...world.nutrients, zones: [zone] } }
  const firstMeal = advanceWorld(start, 1)
  const remaining = firstMeal.nutrients.zones[0]
  assert.equal(remaining.remaining, 6)
  assert(nutrientZoneRadius(remaining, 11) < nutrientZoneRadius(zone, 10))
  assert(firstMeal.entities[id].energy > blob.energy)
  const exhausted = advanceWorld(firstMeal, 1)
  assert.equal(exhausted.nutrients.zones.length, 0)
})

test('las zonas en contacto se fusionan al activarse y reciben un 10 % adicional', () => {
  const cycle = createNutrientCycle()
  recordDecomposition(cycle, site, 1, 50)
  recordDecomposition(cycle, { ...site, x: site.x + 0.01 }, 1, 50)
  assert.equal(advanceNutrientCycle(cycle, 500).activated.length, 0)
  const activation = advanceNutrientCycle(cycle, 501, () => 0)
  const first = activation.activated[0].zone
  const merged = activation.activated[1].zone
  assert.equal(cycle.zones.length, 1)
  assert(Math.abs(merged.initial - 110) < 1e-9)
  assert(merged.radiusKm > first.radiusKm)
  recordDecomposition(cycle, { ...site, x: site.x + 100 }, 2, 50)
  advanceNutrientCycle(cycle, 502, () => 0)
  assert.equal(cycle.zones.length, 2)
  assert.equal(advanceNutrientCycle(cycle, 801).expired.length, 1)
  assert.equal(advanceNutrientCycle(cycle, 802).expired.length, 1)
})

test('dos zonas móviles se fusionan al encontrarse durante la deriva', () => {
  const origin = { x: site.x, y: 270 }
  const second = destinationAt(origin, Math.PI / 2, 21, PRIMORDIAL_RADIUS_KM)
  const cycle = { pending: [], nextId: 3, zones: [
    { ...origin, id: 1, initial: 50, remaining: 50, radiusKm: 1, expires: 300,
      driftBearing: Math.PI / 2, driftKmPerDay: 10, lastMovedDay: 1 },
    { ...second, id: 2, initial: 50, remaining: 50, radiusKm: 1, expires: 300,
      driftBearing: 3 * Math.PI / 2, driftKmPerDay: 10, lastMovedDay: 1 },
  ] }
  const result = advanceNutrientCycle(cycle, 2, () => 0)
  assert.equal(result.activated.length, 1)
  assert.equal(cycle.zones.length, 1)
  assert(Math.abs(cycle.zones[0].remaining - 110) < 1e-9)
})

test('una fusión mayor de 2000 puntos se divide, deriva y no vuelve a fusionarse', () => {
  const cycle = createNutrientCycle()
  recordDecomposition(cycle, site, 1, 1000)
  recordDecomposition(cycle, site, 1, 1000)
  const activated = advanceNutrientCycle(cycle, 501, () => 0.25)
  assert.equal(activated.activated[1].split, true)
  assert.equal(cycle.zones.length, 2)
  assert(cycle.zones.every((zone) => zone.isolated && zone.remaining === 1100))
  const before = { ...cycle.zones[0] }
  advanceNutrientCycle(cycle, 502)
  const movement = distanceKm(before, cycle.zones[0], PRIMORDIAL_RADIUS_KM)
  assert(movement >= 10 - 1e-6 && movement <= 150 + 1e-6)
  advanceNutrientCycle(cycle, 511)
  recordDecomposition(cycle, cycle.zones[0], 11, 50)
  advanceNutrientCycle(cycle, 511)
  assert.equal(cycle.zones.length, 3)
  assert.equal(cycle.zones.filter((zone) => zone.isolated).length, 2)
})

test('un cadáver con más de 4000 puntos se subdivide hasta respetar el límite', () => {
  const cycle = createNutrientCycle()
  recordDecomposition(cycle, site, 1, 5000)
  advanceNutrientCycle(cycle, 501, () => 0)
  assert.equal(cycle.zones.length, 4)
  assert(cycle.zones.every((zone) => zone.remaining === 1250 && zone.isolated))
})

test('una zona grande de una partida anterior se divide al avanzar el día', () => {
  const cycle = { nextId: 2, pending: [], zones: [{ ...site, id: 1, initial: 2400, remaining: 2400, radiusKm: 5, expires: 300 }] }
  advanceNutrientCycle(cycle, 10, () => 0.5)
  assert.equal(cycle.zones.length, 2)
  assert(cycle.zones.every((zone) => zone.remaining === 1200 && zone.isolated))
})
