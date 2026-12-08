import assert from 'node:assert/strict'
import test from 'node:test'
import { blobTraits, primordialPatches } from '../.test-build/blob.js'
import { individualMassKg } from '../.test-build/scale.js'
import { maxHealth } from '../.test-build/vitals.js'
import { advanceWorld, createWorld, mobility } from '../.test-build/world.js'

test('15 días continuos en nutrientes aumentan volumen, capacidad y masa, pero reducen velocidad sin cambiar la cola', () => {
  const world = createWorld(42061, 'primordial')
  const id = world.active.find((entry) => world.entities[entry].species === 'blob')
  const blob = { ...world.entities[id], x: 670, y: 80, energy: 70, born: -100, lastReproduced: 0 }
  const zone = { id: 1, x: blob.x, y: blob.y, radiusKm: 1000, initial: 2000, remaining: 2000,
    expires: 300, driftBearing: 0, driftKmPerDay: 0, lastMovedDay: 0 }
  const start = { ...world, active: [id], entities: { [id]: blob }, nutrients: { zones: [zone], pending: [], nextId: 2 } }
  const day14 = advanceWorld(start, 14)
  const before = day14.entities[id]
  assert.equal(before.nutrientDays, 14)
  assert.equal(before.nutrientGrowthCycles ?? 0, 0)
  const switched = advanceWorld({ ...day14, nutrients: { zones: [{ ...zone, id: 2 }], pending: [], nextId: 3 } }, 1).entities[id]
  assert.equal(switched.nutrientDays, 1)
  assert.equal(switched.nutrientGrowthCycles ?? 0, 0)
  const day15 = advanceWorld(day14, 1)
  const after = day15.entities[id]
  assert.equal(after.nutrientGrowthCycles, 1)
  assert.equal(after.nutrientDays, 15)
  assert.equal(blobTraits(after).nutrientVolume, 1.0025)
  assert.equal(blobTraits(after).tail, blobTraits(before).tail)
  assert(blobTraits(after).capacity > blobTraits(before).capacity)
  assert(maxHealth(after) > maxHealth(before))
  assert(blobTraits(after).attackDamage < blobTraits(before).attackDamage)
  assert(blobTraits(after).mutationFactor > blobTraits(before).mutationFactor)
  assert(individualMassKg(day15, after) > individualMassKg(day15, { ...after, nutrientGrowthCycles: 0 }))
  assert(mobility(day15, after).kmPerHour < mobility(day15, { ...after, nutrientGrowthCycles: 0 }).kmPerHour)
  const outside = advanceWorld({ ...day15, nutrients: { zones: [], pending: [], nextId: 2 } }, 1).entities[id]
  assert.equal(outside.nutrientDays, 0)
  assert.equal(outside.nutrientGrowthCycles, 1)
})

test('los bancos iniciales también cuentan para el crecimiento tras quince días', () => {
  const world = createWorld(42061, 'primordial')
  const id = world.active.find((entry) => world.entities[entry].species === 'blob')
  const bank = primordialPatches[1]
  const blob = { ...world.entities[id], x: bank.x, y: bank.y, born: -100, energy: 80 }
  const start = { ...world, active: [id], entities: { [id]: blob } }
  const after = advanceWorld(start, 15).entities[id]
  assert.equal(after.nutrientZoneId, -2)
  assert.equal(after.nutrientGrowthCycles, 1)
  assert(individualMassKg({ ...world, day: 15 }, after)
    > individualMassKg({ ...world, day: 15 }, { ...after, nutrientGrowthCycles: 0 }))
})
