import assert from 'node:assert/strict'
import test from 'node:test'
import { addEntity, createWorld, inheritFromPair, inheritFromSingle } from '../.test-build/world.js'
import { detects, injure, stats, updateVitals, vitalGenes } from '../.test-build/vitals.js'

test('la salud máxima se hereda y los estados vitales se reinician al nacer', () => {
  const world = { ...createWorld(42, 'classic'), mutationRate: 0 }
  const parents = Object.values(world.entities).filter((entity) => entity.species === 'hare').slice(0, 2)
    .map((entity) => ({ ...entity, vitalGenes: { ...vitalGenes, health: 1.4 } }))
  const plant = Object.values(world.entities).find((entity) => entity.kind === 'flora')
  plant.vitalGenes = { ...vitalGenes, health: 1.4 }
  for (const parent of [...parents, plant]) {
    injure(parent, 60)
    updateVitals(parent, 0, 0, 4)
  }
  const offspring = [
    addEntity(world, 'hare', parents[0], inheritFromPair(world, ...parents)),
    addEntity(world, plant.species, plant, inheritFromSingle(world, plant)),
  ]
  for (const entity of offspring) {
    assert.equal(stats(entity).health, 1.4)
    assert.deepEqual(entity.vitals, { health: 140, hunger: 0, thirst: 0 })
    assert.equal(entity.born, world.day)
  }
})

test('el ángulo visual restringe lo que se detecta fuera del alcance de otros sentidos', () => {
  const body = { vitalGenes: { ...vitalGenes, smell: 0.5, hearing: 0.5 } }
  assert(detects(body, 10, 8, 0, 1))
  assert(!detects(body, 10, 8, Math.PI, 1))
})
