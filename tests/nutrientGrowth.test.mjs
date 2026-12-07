import assert from 'node:assert/strict'
import test from 'node:test'
import { blobTraits } from '../.test-build/blob.js'
import { individualMassKg } from '../.test-build/scale.js'
import { advanceWorld, createWorld, mobility } from '../.test-build/world.js'

test('15 días continuos en nutrientes aumentan volumen, capacidad y masa, pero reducen velocidad sin cambiar la cola', () => {
  const world = createWorld(42061, 'primordial')
  const id = world.active.find((entry) => world.entities[entry].species === 'blob')
  const blob = { ...world.entities[id], x: 670, y: 80, energy: 70, born: -100, lastReproduced: 0 }
  const zone = { id: 1, x: blob.x, y: blob.y, radiusKm: 1000, initial: 10000, remaining: 10000, expires: 300 }
  const start = { ...world, active: [id], entities: { [id]: blob }, nutrients: { zones: [zone], nextId: 2 } }
  const day14 = advanceWorld(start, 14)
  const before = day14.entities[id]
  assert.equal(before.nutrientDays, 14)
  assert.equal(before.nutrientGrowthCycles ?? 0, 0)
  const day15 = advanceWorld(day14, 1)
  const after = day15.entities[id]
  assert.equal(after.nutrientGrowthCycles, 1)
  assert.equal(after.nutrientDays, 15)
  assert.equal(blobTraits(after).nutrientVolume, 1.0025)
  assert.equal(blobTraits(after).tail, blobTraits(before).tail)
  assert(blobTraits(after).capacity > blobTraits(before).capacity)
  assert(individualMassKg(day15, after) > individualMassKg(day15, { ...after, nutrientGrowthCycles: 0 }))
  assert(mobility(day15, after).kmPerHour < mobility(day15, { ...after, nutrientGrowthCycles: 0 }).kmPerHour)
  const outside = advanceWorld({ ...day15, nutrients: { zones: [], nextId: 2 } }, 1).entities[id]
  assert.equal(outside.nutrientDays, 0)
  assert.equal(outside.nutrientGrowthCycles, 1)
})
