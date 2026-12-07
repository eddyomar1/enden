import { clamp } from './terrain.ts'

export const vitalGenes = {
  health: 1, speed: 1, stamina: 1, size: 1, vision: 1, angle: 1,
  hearing: 1, smell: 1, timidity: 1, aggression: 1, reaction: 1, metabolism: 1, intuition: 1,
}

export type VitalGenes = typeof vitalGenes
export type VitalBody = { vitalGenes?: VitalGenes; vitals?: VitalState }
type VitalState = { health: number; hunger: number; thirst: number }

export function inheritVitals(first: VitalBody, other: VitalBody | undefined, rate: number, roll: () => number) {
  const a = first.vitalGenes ?? vitalGenes
  const b = other?.vitalGenes ?? a
  const child = { ...a }
  for (const locus of Object.keys(child) as (keyof VitalGenes)[]) {
    const inherited = roll() < 0.5 ? a[locus] : b[locus]
    child[locus] = clamp(inherited + (roll() < rate ? (roll() - 0.5) * 0.36 : 0), 0.5, 2)
  }
  return child
}

export function stats(body: VitalBody) {
  return body.vitalGenes ?? vitalGenes
}

export function initialVitals(body: VitalBody) {
  return { health: maxHealth(body), hunger: 0, thirst: 0 }
}

export function maxHealth(body: VitalBody & { nutrientGrowthCycles?: number }) {
  return 100 * stats(body).health * 1.0025 ** (body.nutrientGrowthCycles ?? 0)
}

export function updateVitals(body: VitalBody, nutrition: number, hydration: number, elapsedDays = 1) {
  const state = body.vitals ?? initialVitals(body)
  const metabolism = stats(body).metabolism
  body.vitals = {
    hunger: clamp(state.hunger + 0.08 * metabolism * elapsedDays - nutrition, 0, 1),
    thirst: clamp(state.thirst + 0.10 * metabolism * elapsedDays - hydration, 0, 1),
    health: Math.min(maxHealth(body), state.health + (state.health > 0 && nutrition > 0.08 && hydration > 0.1 ? 1 : 0)),
  }
}

export function injure(body: VitalBody, damage: number) {
  if (damage <= 0) return
  const state = body.vitals ?? initialVitals(body)
  body.vitals = { ...state, health: Math.max(0, state.health - damage) }
}

export function senses(body: VitalBody, range: number) {
  const genes = stats(body)
  return { vision: range * genes.vision, angle: Math.min(360, 220 * genes.angle),
    hearing: range * 0.65 * genes.hearing, smell: range * genes.smell }
}

export function detects(body: VitalBody, range: number, distance: number, bearing: number, scent: number) {
  const sense = senses(body, range)
  return distance <= sense.hearing || distance <= sense.smell * scent
    || (distance <= sense.vision && Math.abs(Math.atan2(Math.sin(bearing), Math.cos(bearing))) <= sense.angle * Math.PI / 360)
}

export function reactionFactor(body: VitalBody) {
  const genes = stats(body)
  return genes.aggression / (genes.timidity * genes.reaction)
}
