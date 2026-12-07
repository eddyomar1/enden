import assert from 'node:assert/strict'
import test from 'node:test'
import { buildAnatomy } from '../.test-build/anatomy.js'
import { blobTraits } from '../.test-build/blob.js'
import { ancestralBlobBody, blobBodyPerformance, crossBlobBodies, maxBodyMuscles, maxBodySegments, mutateBlobBody } from '../.test-build/blobBody.js'
import { individualSize } from '../.test-build/scale.js'
import { addEntity, advanceWorld, createWorld, inheritFromSingle, setBodyMutation } from '../.test-build/world.js'

function assertConnected(body) {
  const known = new Set([null])
  for (const segment of body.segments) {
    assert(known.has(segment.parent), 'cada padre debe aparecer antes que sus segmentos hijos')
    assert(!known.has(segment.id))
    known.add(segment.id)
  }
  const ids = new Set(known)
  for (const muscle of body.muscles) {
    assert(known.has(muscle.segment))
    assert(!ids.has(muscle.id))
    ids.add(muscle.id)
  }
  assert(body.segments.length <= maxBodySegments)
  assert(body.muscles.length <= maxBodyMuscles)
}

test('una división crea una articulación visible y cambia el desplazamiento y el gasto real', () => {
  const world = createWorld(42061, 'primordial')
  const founder = world.entities[world.active[0]]
  const splitRolls = [0.32, 0.4, 0.5, 0.5]
  let id = 0
  const mutated = mutateBlobBody(ancestralBlobBody, () => splitRolls.shift() ?? 0.5, () => 'prueba-' + ++id)
  assert.equal(mutated.change.kind, 'split')
  assertConnected(mutated.body)

  const place = { x: 670, y: 180 }
  const inherited = { ...founder, ...place, generation: 2, parents: [founder.id], body: mutated.body,
    bodyChange: mutated.change, bodyPerformance: blobBodyPerformance(mutated.body) }
  const child = addEntity(world, 'blob', place, inherited, 20)
  const control = { ...child, body: ancestralBlobBody, bodyPerformance: blobBodyPerformance(ancestralBlobBody) }
  assert.notEqual(blobTraits(child).energyPerKm, blobTraits(control).energyPerKm)
  const anatomy = buildAnatomy(child, individualSize(world, child).lengthM * 100, 1)
  assert.equal(anatomy.bones.length, 3)
  assert.equal(anatomy.connectors.filter((part) => part.tissue === 'joint').length, 2)
  assert.equal(anatomy.muscles.length, 2)
  assert(anatomy.bones.some((part) => part.structure === mutated.change.part))

  const day = (blob) => advanceWorld({ ...world, active: [blob.id], entities: { [blob.id]: blob } }, 1).entities[blob.id]
  assert.notEqual(day(child).traveledTodayKm, day(control).traveledTodayKm)
  assert.notEqual(day(child).energy, day(control).energy)

  const descendant = inheritFromSingle({ ...world, mutationRate: 0 }, child)
  assert(descendant.body.segments.some((part) => part.id === mutated.change.part))
  assert.equal(descendant.bodyChange, undefined)
})

test('las mutaciones y cruces conservan cuerpos conectados y permiten ganar y perder músculo', () => {
  let rng = 563
  let id = 0
  const random = () => (rng = (Math.imul(1664525, rng) + 1013904223) >>> 0) / 4294967296
  let body = ancestralBlobBody
  let donor = ancestralBlobBody
  const operations = new Set()
  for (let turn = 0; turn < 200; turn++) {
    const mutated = mutateBlobBody(body, random, () => 'prueba-' + ++id)
    operations.add(mutated.change.kind)
    donor = crossBlobBodies(donor, mutated.body, random)
    body = mutated.body
    assertConnected(body)
    assertConnected(donor)
    assert(Object.values(blobBodyPerformance(body)).every(Number.isFinite))
  }
  assert.deepEqual([...operations].sort(), ['duplicate', 'move', 'muscle-add', 'muscle-remove', 'muscle-tune', 'remove', 'shape', 'split'])
  assert.equal(ancestralBlobBody.segments.length, 1)
  assert.equal(ancestralBlobBody.muscles.length, 1)
})

test('la rama sin mutaciones anatómicas conserva el cuerpo ancestral al reproducirse', () => {
  const initial = createWorld(42061, 'primordial')
  const parent = initial.entities[initial.active[0]]
  const control = { ...setBodyMutation(initial, false), mutationRate: 1 }
  const experiment = { ...initial, mutationRate: 1 }
  assert(Array.from({ length: 30 }, () => inheritFromSingle(experiment, parent)).some((child) => child.bodyChange))
  assert(Array.from({ length: 30 }, () => inheritFromSingle(control, parent)).every((child) =>
    child.body === ancestralBlobBody && child.bodyChange === undefined))
})
