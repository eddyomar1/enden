import { isBasal } from './species.ts'
import type { BasalId } from './species.ts'
import { clamp, depthAt } from './terrain.ts'
import type { Animal, World } from './world.ts'

export const isolationDistance = 0.22

export type EvolvedSpecies = {
  id: string
  root: BasalId
  parent: string | null
  day: number
  specimen: number | null
}

export type PendingSplit = { parent: string; day: number; members: number[] }

function trait(animal: Animal, locus: number) {
  return (animal.genome[0][locus] + animal.genome[1][locus]) / 2
}

export function phenotype(animal: Animal) {
  const size = trait(animal, 0)
  const limbs = trait(animal, 1)
  const senses = trait(animal, 3)
  const shape = trait(animal, 4)
  const pigment = trait(animal, 5)
  const diet = trait(animal, 6)
  const display = trait(animal, 8)
  const roaming = trait(animal, 7) * 0.7 + (1 - trait(animal, 9)) * 0.3
  return {
    lengthFactor: 0.45 + size * 1.5,
    bodyRatio: 0.29 + shape * 0.75,
    limbLength: 0.12 + limbs * 0.67,
    antennaLength: 0.10 + senses * 0.52,
    appendages: limbs >= 0.68 ? 3 : limbs >= 0.40 ? 2 : 1,
    color: `hsl(${Math.round(21 + (pigment * 0.65 + display * 0.35) * 282)} 58% 68%)`,
    markings: Math.floor(display * 5) + 1,
    diet: diet >= 0.72 ? 'hunter' : diet >= 0.48 ? 'omnivore' : 'grazer',
    roaming: roaming >= 0.49 ? 'explorer' : 'resident',
  } as const
}

export function geneticDistance(first: Animal, second: Animal): number | null {
  if (first.species !== second.species || !isBasal(first.species)) return null
  let distance = 0
  const [a, b] = first.genome
  const [c, d] = second.genome
  let totalWeight = 0
  for (let locus = 0; locus < a.length; locus++) {
    const direct = Math.abs(a[locus] - c[locus]) + Math.abs(b[locus] - d[locus])
    const swapped = Math.abs(a[locus] - d[locus]) + Math.abs(b[locus] - c[locus])
    const weight = locus === 8 || locus === 9 ? 0.19 : locus >= 10 ? 0.025 : 0.015
    distance += Math.min(direct, swapped) * weight
    totalWeight += 2 * weight
  }
  return distance / totalWeight
}

export function compatibilityAt(distance: number) {
  return Math.max(0, 1 - (distance / isolationDistance) ** 2)
}

export function localAdaptation(world: World, animal: Animal) {
  const { rain, temperature } = world.climate[animal.zone]
  const preference = animal.species === 'swimmer'
    ? clamp(depthAt(animal.x, animal.y) * 1.25 + (temperature - 22) * 0.025, 0.08, 0.93)
    : clamp((rain - 53) * 0.068 + (23 - temperature) * 0.02 + 0.10, 0.08, 0.92)
  const pattern = trait(animal, 8) - preference
  const rhythm = trait(animal, 9) - (1 - preference)
  return Math.exp(-12 * (pattern * pattern + rhythm * rhythm))
}

// A series of compatible crosses can connect populations even when the two extremes cannot pair directly.
export function reproductiveGroups(animals: Animal[]) {
  const parents = animals.map((_, index) => index)
  function root(index: number) {
    while (parents[index] !== index) {
      parents[index] = parents[parents[index]]
      index = parents[index]
    }
    return index
  }
  for (let first = 0; first < animals.length; first++) {
    for (let second = first + 1; second < animals.length; second++) {
      const a = root(first)
      const b = root(second)
      if (a === b || animals[first].sex === animals[second].sex || animals[first].sex === 'asexual' || animals[second].sex === 'asexual') continue
      const distance = geneticDistance(animals[first], animals[second])
      if (distance !== null && distance < isolationDistance) parents[b] = a
    }
  }
  const groups = new Map<number, Animal[]>()
  animals.forEach((animal, index) => {
    const ancestor = root(index)
    const group = groups.get(ancestor)
    if (group) group.push(animal)
    else groups.set(ancestor, [animal])
  })
  return [...groups.values()].sort((a, b) => b.length - a.length)
}
