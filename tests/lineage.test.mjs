import assert from 'node:assert/strict'
import test from 'node:test'
import { nextLivingDescendant } from '../.test-build/lineage.js'

test('el seguimiento prioriza la generación más cercana, luego al descendiente más antiguo', () => {
  const entities = {
    1: { id: 1, born: 0, parents: null, died: 30 },
    2: { id: 2, born: 5, parents: [1], died: 32 },
    3: { id: 3, born: 9, parents: [1], died: null },
    4: { id: 4, born: 8, parents: [1], died: null },
    5: { id: 5, born: 10, parents: [2, 4], died: null },
  }
  assert.equal(nextLivingDescendant(entities, 1)?.id, 4)
  assert.equal(nextLivingDescendant(entities, 2, 1)?.id, 5)
  assert.equal(nextLivingDescendant(entities, 5, 1)?.id, 4)
  assert.equal(nextLivingDescendant(entities, 5), undefined)
})
