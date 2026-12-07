import assert from 'node:assert/strict'
import test from 'node:test'
import { compactWorld, createWorld } from '../.test-build/world.js'
import { applyUpdate, updateFrom } from '../.test-build/lab.js'

test('conserva un representante por sexo, especie y era y retira las fichas y zonas caducadas del cliente', () => {
  const initial = createWorld(42, 'primordial')
  const founder = initial.entities[initial.active[0]]
  const old = [
    { ...founder, id: 8001, born: 0, died: 100, sex: 'female' },
    { ...founder, id: 8002, born: 20, died: 110, sex: 'female' },
    { ...founder, id: 8003, born: 10, died: 150, sex: 'male' },
    { ...founder, id: 8004, born: 510, died: 550, sex: 'female' },
    { ...founder, id: 8005, born: 520, died: 990, sex: 'female' },
  ]
  const world = { ...initial, day: 1000, active: [], entities: Object.fromEntries(old.map((entry) => [entry.id, entry])),
    history: initial.history, interventions: [{ id: 1, day: 600, kind: 'ambiente', text: 'Apareció la zona de nutrientes 9.' }],
    nutrients: { ...initial.nutrients, zones: [], pending: [] } }
  const previous = { ...world, entities: { ...world.entities } }
  compactWorld(world)
  assert.deepEqual(Object.keys(world.entities).map(Number).sort(), [8001, 8003, 8004, 8005])
  assert.equal(world.interventions.length, 0)
  const update = updateFrom({ world, reference: null, forkDay: null, release: null },
    { world: previous, reference: null, forkDay: null, release: null })
  assert.deepEqual(update.removed, [8002])
  assert.equal(applyUpdate(update, previous).entities[8002], undefined)
  assert.equal(world.history[0].day, 0)
})
