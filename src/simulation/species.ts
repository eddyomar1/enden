import type { Habitat } from './terrain.ts'
import { primordialInitialConditions } from './initialConditions.ts'

export type BasalId = 'crawler' | 'swimmer' | 'axial'
export type Scenario = 'primordial' | 'evolution' | 'classic'
export type FaunaId = BasalId | 'blob' | 'bite' | 'deer' | 'hare' | 'fox' | 'lynx' | 'surgeon' | 'turtle' | 'grouper' | 'shark'
export type FloraId = 'heather' | 'fern' | 'eelgrass' | 'kelp' | 'seaflower'
export type SpeciesId = FaunaId | FloraId
export type Chromosome = number[]

type Common = {
  name: string
  habitat: Habitat
  color: string
  maturity: number
  lifespan: number
  breedingInterval: number
  fertility: number
  baseline: Chromosome
  observedGene: number
  genes: readonly string[]
  descriptions: readonly string[]
}

export type GrazingDiet = { mode: 'herbivore'; preferred: FloraId; bite: number; nutrition: number }
export type HuntingDiet = { mode: 'carnivore'; prey: readonly FaunaId[] }
type Fauna = Common & { kind: 'fauna'; movement: { kmPerHour: number; hoursPerDay: number }; diet: GrazingDiet | HuntingDiet | { mode: 'absorption' } }
type Flora = Common & { kind: 'flora'; facilitator: FaunaId } & (
  { habitat: 'land' } | { habitat: 'sea'; depth: { min: number; max: number } }
)

const landHerbivoreGenes = {
  genes: ['Constitución', 'Movilidad', 'Tolerancia al ámbar', 'Olfato'],
  descriptions: [
    'Influye en el tamaño y el costo de mantenerse activo.',
    'Determina la distancia que puede recorrer en un día.',
    'Acelera la eliminación del compuesto amargo.',
    'Amplía el área en la que detecta alimento.',
  ],
}

const seaHerbivoreGenes = {
  genes: ['Constitución', 'Natación', 'Eficiencia digestiva', 'Percepción'],
  descriptions: [
    'Influye en el tamaño y el costo de mantenerse activo.',
    'Determina la distancia que puede nadar en un día.',
    'Aumenta la energía que obtiene de la vegetación marina.',
    'Amplía el área en la que detecta alimento.',
  ],
}

const predatorGenes = {
  genes: ['Constitución', 'Movilidad', 'Destreza de caza', 'Percepción'],
  descriptions: [
    'Influye en el tamaño y el costo de mantenerse activo.',
    'Determina la distancia que puede recorrer en un día.',
    'Aumenta la probabilidad de capturar una presa cercana.',
    'Amplía el área en la que detecta a sus presas.',
  ],
}

const marinePlantGenes = {
  genes: ['Crecimiento', 'Tolerancia térmica', 'Rebrote', 'Dispersión'],
  descriptions: [
    'Determina el ritmo de reposición de biomasa.',
    'Reduce el efecto de los cambios de temperatura del mar.',
    'Influye en la recuperación posterior al consumo.',
    'Influye en la distancia a la que pueden establecerse sus descendientes.',
  ],
}

const basalGenes = {
  genes: ['Tamaño corporal', 'Apéndices', 'Digestión', 'Sentidos', 'Silueta', 'Pigmentación', 'Dieta', 'Exploración', 'Señal de cortejo', 'Ritmo de cortejo'],
  descriptions: [
    'Cambia el tamaño, la masa y la relación entre cazador y presa.',
    'Alarga los apéndices y modifica la locomoción.',
    'Modifica la digestión y la tolerancia al compuesto del brezo.',
    'Alarga las antenas y amplía la búsqueda de alimento.',
    'Cambia la proporción entre el largo y el ancho del cuerpo.',
    'Cambia el color de la piel.',
    'Afecta si busca vegetación, alterna fuentes de alimento o intenta cazar.',
    'Modifica cuánto se desplaza al explorar.',
    'Cambia el patrón del lomo y participa en el reconocimiento de pareja.',
    'Ajusta la actividad al ambiente e influye en la compatibilidad reproductiva.',
  ],
}

const axialGenes = {
  genes: [...basalGenes.genes, 'Segmentación del torso', 'Caja torácica', 'Proyección axial', 'Ángulo articular', 'Grosor óseo', 'Proporción distal'],
  descriptions: [...basalGenes.descriptions,
    'Modifica cuántas vértebras sostienen el torso.',
    'Modifica el número de pares de costillas, su curvatura y el ancho del pecho.',
    'Distribuye el largo del cuerpo entre el torso, el cuello y la cola.',
    'Modifica la abertura y la flexión de las extremidades.',
    'Modifica el grosor de los huesos del esqueleto.',
    'Modifica la proporción entre el hueso proximal y el distal de cada extremidad.',
  ],
}

export function isBasal(id: SpeciesId): id is BasalId {
  return id === 'crawler' || id === 'swimmer' || id === 'axial'
}

export const species: Record<FaunaId, Fauna> & Record<FloraId, Flora> = {
  blob: {
    name: 'Blob', kind: 'fauna', habitat: 'sea', color: '#8ce7c5', maturity: 8, lifespan: 158,
    movement: { kmPerHour: 0.16, hoursPerDay: 3.6 }, diet: { mode: 'absorption' },
    breedingInterval: 18, fertility: 0.38, baseline: [0.48, 0.52, 0.54, 0.50, 0.50], observedGene: 1,
    genes: ['Ancho del torso', 'Largo de la cola', 'Absorción', 'Flexión', 'Fuerza muscular'],
    descriptions: [
      'Un torso más ancho crece en largo y grosor, aumenta la reserva de energía y exige más mantenimiento. Puede superar el 100 %.',
      'Una cola más larga aumenta la velocidad y reduce el coste por kilómetro. Su tamaño puede superar el 100 %.',
      'Cambia cuánta energía obtiene al absorber nutrientes.',
      'Cambia el ángulo del único pivote que mueve la cola.',
      'Aumenta la fuerza, la agresividad y el mantenimiento. Reduce el daño de los elementos y el radio de exploración. La musculatura puede seguir creciendo por encima del 100 %.',
    ],
  },
  bite: {
    name: 'Bit / Bite', kind: 'fauna', habitat: 'sea', color: '#f0a67d', maturity: primordialInitialConditions.bites.maturityDays, lifespan: 160,
    movement: { kmPerHour: 3, hoursPerDay: 7 }, diet: { mode: 'carnivore', prey: ['blob'] },
    breedingInterval: 18, fertility: 1, baseline: [0.5, 0.5, 1 / 16], observedGene: 2,
    genes: ['Maduración larvaria', 'Distancia de puesta', 'Resistencia de vuelo'],
    descriptions: [
      'Determina los días que tarda un Bit en convertirse en Bite.',
      'Aumenta o reduce la separación con los Blobs que el Bite busca al poner. El mínimo es 100 km.',
      'Determina cuántas horas seguidas puede volar el adulto antes de descansar.',
    ],
  },
  crawler: {
    name: 'Reptante ancestral', kind: 'fauna', habitat: 'land', color: '#dce49a', maturity: 10, lifespan: 77,
    movement: { kmPerHour: 0.7, hoursPerDay: 2 }, diet: { mode: 'herbivore', preferred: 'fern', bite: 0.052, nutrition: 173 },
    breedingInterval: 11, fertility: 0.56, baseline: [0.41, 0.33, 0.49, 0.34, 0.47, 0.46, 0.31, 0.39, 0.50, 0.50], observedGene: 6,
    ...basalGenes,
  },
  swimmer: {
    name: 'Nadador ancestral', kind: 'fauna', habitat: 'sea', color: '#83dadd', maturity: 12, lifespan: 82,
    movement: { kmPerHour: 0.55, hoursPerDay: 3 }, diet: { mode: 'herbivore', preferred: 'eelgrass', bite: 0.045, nutrition: 195 },
    breedingInterval: 12, fertility: 0.53, baseline: [0.38, 0.34, 0.48, 0.37, 0.43, 0.48, 0.32, 0.42, 0.50, 0.50], observedGene: 6,
    ...basalGenes,
  },
  axial: {
    name: 'Axial de Nácar', kind: 'fauna', habitat: 'land', color: '#f0b390', maturity: 12, lifespan: 86,
    movement: { kmPerHour: 0.62, hoursPerDay: 2.2 }, diet: { mode: 'herbivore', preferred: 'fern', bite: 0.047, nutrition: 179 },
    breedingInterval: 12, fertility: 0.54, observedGene: 11,
    baseline: [0.37, 0.50, 0.50, 0.40, 0.48, 0.20, 0.33, 0.40, 0.66, 0.40, 0.44, 0.48, 0.46, 0.50, 0.47, 0.49],
    ...axialGenes,
  },
  deer: {
    name: 'Ciervo de bruma', kind: 'fauna', habitat: 'land', color: '#d6ed91', maturity: 25, lifespan: 150,
    movement: { kmPerHour: 2.6, hoursPerDay: 3 }, diet: { mode: 'herbivore', preferred: 'heather', bite: 0.106, nutrition: 143 },
    breedingInterval: 30, fertility: 0.16, baseline: [0.64, 0.62, 0.55, 0.55], observedGene: 2,
    ...landHerbivoreGenes,
  },
  hare: {
    name: 'Liebre del junco', kind: 'fauna', habitat: 'land', color: '#efba84', maturity: 18, lifespan: 102,
    movement: { kmPerHour: 1.8, hoursPerDay: 1.5 }, diet: { mode: 'herbivore', preferred: 'fern', bite: 0.084, nutrition: 153 },
    breedingInterval: 24, fertility: 0.22, baseline: [0.44, 0.72, 0.32, 0.64], observedGene: 2,
    ...landHerbivoreGenes,
  },
  fox: {
    name: 'Zorro serrano', kind: 'fauna', habitat: 'land', color: '#f7916b', maturity: 28, lifespan: 173,
    movement: { kmPerHour: 3.4, hoursPerDay: 3 }, diet: { mode: 'carnivore', prey: ['hare'] },
    breedingInterval: 36, fertility: 0.15, baseline: [0.56, 0.72, 0.64, 0.64], observedGene: 2,
    ...predatorGenes,
  },
  lynx: {
    name: 'Lince de corona', kind: 'fauna', habitat: 'land', color: '#f3a8cf', maturity: 40, lifespan: 222,
    movement: { kmPerHour: 3.0, hoursPerDay: 3 }, diet: { mode: 'carnivore', prey: ['deer', 'fox', 'hare'] },
    breedingInterval: 58, fertility: 0.06, baseline: [0.80, 0.70, 0.75, 0.67], observedGene: 2,
    ...predatorGenes,
  },
  heather: {
    name: 'Brezo ámbar', kind: 'flora', habitat: 'land', color: '#e3b66b', maturity: 23, lifespan: 270,
    facilitator: 'deer',
    breedingInterval: 34, fertility: 0.1, baseline: [0.57, 0.56, 0.55, 0.60], observedGene: 1,
    genes: ['Crecimiento', 'Defensa basal', 'Sensibilidad a mordidas', 'Dispersión'],
    descriptions: [
      'Determina el ritmo de reposición de hojas.',
      'Influye en la concentración de compuesto amargo antes de una mordida.',
      'Influye en la defensa que se activa después de una mordida.',
      'Influye en la distancia a la que pueden llegar sus semillas.',
    ],
  },
  fern: {
    name: 'Helecho de agua', kind: 'flora', habitat: 'land', color: '#79d4ad', maturity: 16, lifespan: 178,
    facilitator: 'hare',
    breedingInterval: 28, fertility: 0.1, baseline: [0.68, 0.50, 0.53, 0.55], observedGene: 2,
    genes: ['Crecimiento', 'Retención de agua', 'Tolerancia al daño', 'Dispersión'],
    descriptions: [
      'Determina el ritmo de reposición de hojas.',
      'Reduce el estrés causado por el suelo seco.',
      'Influye en el rebrote posterior a una mordida.',
      'Influye en la distancia a la que llegan las esporas.',
    ],
  },
  surgeon: {
    name: 'Pez cirujano celeste', kind: 'fauna', habitat: 'sea', color: '#8ee3fd', maturity: 18, lifespan: 123,
    movement: { kmPerHour: 0.52, hoursPerDay: 3 }, diet: { mode: 'herbivore', preferred: 'eelgrass', bite: 0.066, nutrition: 200 },
    breedingInterval: 24, fertility: 0.24, baseline: [0.34, 0.76, 0.64, 0.68], observedGene: 2,
    ...seaHerbivoreGenes,
  },
  turtle: {
    name: 'Tortuga de marea', kind: 'fauna', habitat: 'sea', color: '#8ce9a5', maturity: 28, lifespan: 205,
    movement: { kmPerHour: 1.5, hoursPerDay: 5 }, diet: { mode: 'herbivore', preferred: 'kelp', bite: 0.087, nutrition: 172 },
    breedingInterval: 35, fertility: 0.14, baseline: [0.72, 0.52, 0.68, 0.54], observedGene: 2,
    ...seaHerbivoreGenes,
  },
  grouper: {
    name: 'Mero de arrecife', kind: 'fauna', habitat: 'sea', color: '#f7ad68', maturity: 29, lifespan: 161,
    movement: { kmPerHour: 0.84, hoursPerDay: 3 }, diet: { mode: 'carnivore', prey: ['surgeon'] },
    breedingInterval: 34, fertility: 0.18, baseline: [0.65, 0.62, 0.62, 0.64], observedGene: 2,
    ...predatorGenes,
  },
  shark: {
    name: 'Tiburón de plata', kind: 'fauna', habitat: 'sea', color: '#c5b9ff', maturity: 38, lifespan: 227,
    movement: { kmPerHour: 3.2, hoursPerDay: 6 }, diet: { mode: 'carnivore', prey: ['turtle', 'surgeon', 'grouper'] },
    breedingInterval: 54, fertility: 0.08, baseline: [0.84, 0.75, 0.68, 0.75], observedGene: 2,
    ...predatorGenes,
  },
  eelgrass: {
    name: 'Hierba de marea', kind: 'flora', habitat: 'sea', color: '#a9db83', maturity: 17, lifespan: 185,
    facilitator: 'surgeon',
    breedingInterval: 25, fertility: 0.15, baseline: [0.67, 0.55, 0.56, 0.60], observedGene: 2,
    depth: { min: 0.02, max: 0.36 }, ...marinePlantGenes,
  },
  kelp: {
    name: 'Cinta dorada', kind: 'flora', habitat: 'sea', color: '#f2d084', maturity: 23, lifespan: 233,
    facilitator: 'turtle',
    breedingInterval: 32, fertility: 0.12, baseline: [0.62, 0.52, 0.60, 0.60], observedGene: 2,
    depth: { min: 0.12, max: 0.64 }, ...marinePlantGenes,
  },
  seaflower: {
    name: 'Estrella salina', kind: 'flora', habitat: 'sea', color: '#e595b0', maturity: 20, lifespan: 198,
    facilitator: 'turtle',
    breedingInterval: 29, fertility: 0.13, baseline: [0.57, 0.70, 0.57, 0.68], observedGene: 2,
    depth: { min: 0.27, max: 0.83 }, ...marinePlantGenes,
  },
}

export const speciesIds = Object.keys(species) as SpeciesId[]
export const evolutionSpecies = speciesIds.filter((id) => isBasal(id) || species[id].kind === 'flora')
export const classicSpecies = speciesIds.filter((id) => !isBasal(id) && id !== 'blob' && id !== 'bite')
export const scenarioSpecies: Record<Scenario, SpeciesId[]> = { primordial: ['blob', 'bite'], evolution: evolutionSpecies, classic: classicSpecies }
export const habitatLabels: Record<Habitat, string> = { land: 'Tierra', sea: 'Mar' }

export function isFauna(id: SpeciesId): id is FaunaId {
  return species[id].kind === 'fauna'
}

export function isApex(id: FaunaId) {
  const diet = species[id].diet
  return diet.mode === 'carnivore' && diet.prey.some((prey) => species[prey].diet.mode === 'carnivore')
}
