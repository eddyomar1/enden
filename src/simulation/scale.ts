import { stats } from './vitals.ts'
import { isBasal, species } from './species.ts'
import type { SpeciesId } from './species.ts'
import { phenotype } from './evolution.ts'
import { blobTailFraction, blobTraits } from './blob.ts'
import { ancestralBlobBody, blobBodyExtent } from './blobBody.ts'
import { biteTraits, isBite } from './bite.ts'
export { PLANET_RADIUS_KM } from './terrain.ts'
import { ageOf, gene, isBlob } from './world.ts'
import type { Entity, World } from './world.ts'

// Referencias de diseño para individuos adultos de las especies ficticias.
export const adultSize: Record<SpeciesId, { massKg: number; lengthM: number }> = {
  blob: { massKg: 0.018, lengthM: 0.08 },
  bite: { massKg: 0.009, lengthM: 0.14 },
  crawler: { massKg: 0.075, lengthM: 0.13 },
  swimmer: { massKg: 0.039, lengthM: 0.10 },
  axial: { massKg: 0.024, lengthM: 0.10 },
  deer: { massKg: 58, lengthM: 1.45 },
  hare: { massKg: 3.2, lengthM: 0.55 },
  fox: { massKg: 6.8, lengthM: 0.72 },
  lynx: { massKg: 23, lengthM: 0.95 },
  heather: { massKg: 0.65, lengthM: 0.55 },
  fern: { massKg: 0.22, lengthM: 0.46 },
  surgeon: { massKg: 0.38, lengthM: 0.25 },
  turtle: { massKg: 72, lengthM: 1 },
  grouper: { massKg: 9.5, lengthM: 0.78 },
  shark: { massKg: 185, lengthM: 2.7 },
  eelgrass: { massKg: 0.018, lengthM: 0.5 },
  kelp: { massKg: 1.4, lengthM: 2.6 },
  seaflower: { massKg: 0.09, lengthM: 0.32 },
}

export function individualMassKg(world: World, entity: Entity) {
  return sizeFactors(world, entity).massKg
}

export function individualSize(world: World, entity: Entity) {
  if (!isBlob(entity)) return sizeFactors(world, entity)
  const traits = blobTraits(entity)
  const size = sizeFactors(world, entity, traits)
  const extent = blobBodyExtent(entity.body ?? ancestralBlobBody, blobTailFraction(traits.tail))
  return { massKg: size.massKg, lengthM: size.lengthM * extent.length }
}

function sizeFactors(world: World, entity: Entity, traits = isBlob(entity) ? blobTraits(entity) : null) {
  const reference = adultSize[entity.species]
  const scale = stats(entity).size
  const adult = { massKg: reference.massKg * scale ** 3, lengthM: reference.lengthM * scale }
  if (isBite(entity)) {
    if (entity.bite.stage === 'adult') return adult
    const progress = Math.min(1, ageOf(world, entity) / biteTraits(entity).maturityDays)
    return { massKg: (0.001 + 0.005 * progress) * scale ** 3, lengthM: (0.016 + 0.024 * progress) * scale }
  }
  const maturity = species[entity.species].maturity
  const growth = entity.kind === 'flora' ? entity.biomass : 0.16 + 0.84 * Math.min(1, ageOf(world, entity) / maturity)
  if (entity.kind === 'fauna' && isBasal(entity.species)) {
    const { lengthFactor, bodyRatio } = phenotype(entity)
    return { massKg: adult.massKg * growth * lengthFactor ** 3 * (0.5 + bodyRatio), lengthM: adult.lengthM * Math.cbrt(growth) * lengthFactor }
  }
  const massFactor = growth * (0.8 + (traits?.torso ?? gene(entity, 0)) * 0.4)
  const lengthGrowth = (1 + (traits?.sizeBonus ?? 0)) * (traits?.lengthGrowth ?? 1)
  const thicknessGrowth = traits?.thicknessGrowth ?? 1
  const nutrientScale = traits?.nutrientVolume ?? 1
  return {
    massKg: adult.massKg * massFactor * lengthGrowth ** 3 * thicknessGrowth ** 2 * (traits?.bodyMassFactor ?? 1),
    lengthM: adult.lengthM * Math.cbrt(massFactor) * lengthGrowth * Math.cbrt(nutrientScale),
  }
}

const number = new Intl.NumberFormat('es-ES', { maximumFractionDigits: 2 })

export function formatMass(kg: number) {
  return kg < 1 ? number.format(kg * 1000) + ' g' : number.format(kg) + ' kg'
}

export function formatLength(m: number) {
  return m < 1 ? number.format(m * 100) + ' cm' : number.format(m) + ' m'
}
