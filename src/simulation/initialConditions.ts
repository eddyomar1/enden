import type { VitalGenes } from './vitals.ts'

const defaultVitalGenes: VitalGenes = {
  health: 1, speed: 1, stamina: 1, size: 1, vision: 1, angle: 1,
  hearing: 1, smell: 1, timidity: 1, aggression: 1, reaction: 1, metabolism: 1, intuition: 1,
}

// Ajusta aquí los valores de la primera generación del escenario primordial.
// Los porcentajes de energía se aplican a la capacidad máxima de cada individuo.
export const primordialInitialConditions = {
  blobs: {
    count: 500,
    femaleShare: 0.5,
    ageDays: { min: 8, max: 16 },
    energyPercent: { min: 78, max: 96 },
    genomeBaseline: [0.48, 0.52, 0.54, 0.50, 0.50],
    genomeVariation: 0.25,
    vitalGenes: { ...defaultVitalGenes },
    tolerances: { soup: 100, biofilm: 70 },
  },
  bites: {
    initialLarvae: 300,
    initialAdults: 0,
    femaleShare: 0.5,
    genomeBaseline: [0.5, 0.5, 1 / 16],
    vitalGenes: { ...defaultVitalGenes },
    maturityDays: 200,
    larvalMortalityChance: 0.30,
  },
}
