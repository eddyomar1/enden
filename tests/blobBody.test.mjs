import assert from 'node:assert/strict'
import test from 'node:test'
import { buildAnatomy } from '../.test-build/anatomy.js'
import { blobTraits } from '../.test-build/blob.js'
import { ancestralBlobBody, appendageCapabilities, blobBodyPerformance, crossBlobBodies, maxBodyMuscles, maxBodySegments, mutateBlobBody } from '../.test-build/blobBody.js'
import { individualSize } from '../.test-build/scale.js'
import { addEntity, advanceWorld, createWorld, inheritFromSingle, mobility, setBodyMutation } from '../.test-build/world.js'
import { primordialIslands } from '../.test-build/terrain.js'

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
  assert.deepEqual([...operations].sort(), ['duplicate', 'move', 'muscle-add', 'muscle-remove', 'muscle-tune', 'remove', 'shape', 'specialize', 'split'])
  assert.equal(ancestralBlobBody.segments.length, 1)
  assert.equal(ancestralBlobBody.muscles.length, 1)
})

test('extremidades heredadas producen apoyo terrestre, alas, salto, aletas y aguijones visibles', () => {
  const world = createWorld(42061, 'primordial')
  const founder = world.entities[world.active[0]]
  const segment = (id, yaw, pitch, membrane, support, point) => ({
    id, parent: null, anchor: 0.55, length: 1, radius: 0.08, yaw, pitch, flexibility: 0.8,
    membrane, support, point,
  })
  const limbs = [
    segment('leg-left', -Math.PI / 2, -0.4, 0, 1, 0),
    segment('leg-right', Math.PI / 2, -0.4, 0, 1, 0),
    segment('wing-left', -Math.PI / 2, 0.4, 1, 0.7, 0),
    segment('wing-right', Math.PI / 2, 0.4, 1, 0.7, 0),
    segment('sting', 0, 0, 0, 1, 1),
  ]
  const body = { segments: [...ancestralBlobBody.segments, ...limbs], muscles: [
    ...ancestralBlobBody.muscles,
    ...limbs.map((part) => ({ id: 'muscle-' + part.id, segment: part.id, from: 0.2, to: 0.7,
      side: 1, strength: 1, phase: 0 })),
  ] }
  assertConnected(body)
  const capabilities = appendageCapabilities(body)
  assert(capabilities.canWalk && capabilities.canFly && capabilities.jumpRangeKm > 0)
  assert(capabilities.fins > 0 && capabilities.spikes > 0)
  const equipped = { ...founder, ...primordialIslands[0], body, bodyPerformance: blobBodyPerformance(body) }
  const control = { ...equipped, body: ancestralBlobBody, bodyPerformance: blobBodyPerformance(ancestralBlobBody) }
  assert(mobility(world, equipped).kmPerDay > mobility(world, control).kmPerDay)
  const legBody = { segments: body.segments.filter((part) => !part.id.startsWith('wing')),
    muscles: body.muscles.filter((muscle) => !muscle.segment.startsWith('wing')) }
  const walker = { ...equipped, body: legBody, bodyPerformance: blobBodyPerformance(legBody) }
  assert(appendageCapabilities(legBody).canWalk && !appendageCapabilities(legBody).canFly)
  assert(mobility(world, walker).kmPerDay > 0)
  const walked = advanceWorld({ ...world, active: [walker.id], entities: { [walker.id]: walker } }, 1).entities[walker.id]
  assert(walked.traveledTodayKm > 0 && walked.zone === 'island')
  assert(blobTraits(equipped).biteCounterDamage > blobTraits(control).biteCounterDamage)
  assert(blobTraits(equipped).biteEscapeChance > blobTraits(control).biteEscapeChance)
  const anatomy = buildAnatomy(equipped, individualSize(world, equipped).lengthM * 100)
  assert.equal(anatomy.membranes.length, 2)
  assert(anatomy.bones.some((bone) => bone.name.includes('ala')))
  assert(anatomy.bones.some((bone) => bone.name.includes('aguijón')))
  const descendant = inheritFromSingle({ ...world, mutationRate: 0 }, equipped)
  assert.deepEqual(descendant.body.segments, body.segments)
  assert.deepEqual(appendageCapabilities(descendant.body), capabilities)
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
