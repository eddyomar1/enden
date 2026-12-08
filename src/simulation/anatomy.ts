import { phenotype } from './evolution.ts'
import { gene, isBlob } from './world.ts'
import { blobTailFraction, blobTraits } from './blob.ts'
import { ancestralBlobBody, appendageRole, blobBodyExtent, interpolateBodyPoint, poseBlobBody } from './blobBody.ts'
import type { Animal, BlobAnimal, Entity } from './world.ts'

export type Point3 = { x: number; y: number; z: number }
export type BoneRegion = 'head' | 'torso' | 'limbs' | 'tail'
export type Bone = { id: string; name: string; region: BoneRegion; points: Point3[]; radius: number; loci: number[]; tissue?: 'joint' | 'ligament' | 'muscle'; skinRadius?: number; structure?: string }
export type SkinSection = { center: Point3; breadth: number; height: number }
export type Membrane = { points: Point3[]; kind: 'aleta' | 'ala' }
export type AxialAnimal = Animal & { species: 'axial' }
export type AnatomicalAnimal = AxialAnimal | BlobAnimal
export type Anatomy = {
  length: number
  torsoLength: number
  torsoWidth: number
  vertebrae: number
  ribs: number
  limbPairs: number
  color: string
  bones: Bone[]
  connectors?: Bone[]
  muscles?: Bone[]
  footprint?: number
  skin: SkinSection[]
  membranes?: Membrane[]
}

const point = (x: number, y = 0, z = 0): Point3 => ({ x, y, z })

export function hasAnatomy(entity: Entity): entity is AnatomicalAnimal {
  return isBlob(entity) || (entity.kind === 'fauna' && entity.species === 'axial')
}

export function boneLength({ points }: Bone) {
  return points.slice(1).reduce((length, tip, index) => {
    const base = points[index]
    return length + Math.hypot(tip.x - base.x, tip.y - base.y, tip.z - base.z)
  }, 0)
}

function blobAnatomy(animal: BlobAnimal, length: number, pose: number): Anatomy {
  const { torso, tail, thicknessGrowth } = blobTraits(animal)
  const body = animal.body ?? ancestralBlobBody
  const tailFraction = blobTailFraction(tail)
  const extent = blobBodyExtent(body, tailFraction)
  const baseline = length / extent.length
  const tailLength = baseline * tailFraction
  const torsoLength = baseline - tailLength
  const offset = extent.center * baseline
  const width = baseline * (0.17 + torso * 0.15) * thicknessGrowth
  const height = width * 0.67
  const radius = baseline * (0.018 + torso * 0.018)
  const place = ({ x, y, z }: Point3) => point(x - offset, y, z)
  const at = (t: number, y = 0, z = 0) => place(point(torsoLength * t, y, z))
  const swing = 0.28 + gene(animal, 3) * 0.82
  const posed = poseBlobBody(body, pose * Math.PI / 2, tailLength, torsoLength, swing)
  const bones: Bone[] = [
    { id: 'core', name: 'Hueso del torso', region: 'torso', points: [at(0), at(0.76, 0, height * 0.10)], radius, loci: [0, 1] },
  ]
  const connectors: Bone[] = []
  const membranes: Membrane[] = []
  for (const part of posed.values()) {
    const { segment, start, end } = part
    const original = segment.id === 'rudder'
    const role = appendageRole(segment)
    const label = original ? 'caudal' : `${role} · ${segment.id}`
    const region = original || segment.parent === 'rudder' ? 'tail' : 'limbs'
    const thickness = tailLength * segment.radius
    bones.push({ id: segment.id, name: original ? 'Hueso de la cola' : `Hueso de ${label}`, region,
      points: [place(start), place(end)], radius: thickness * 0.55, skinRadius: thickness * 1.6,
      loci: [0, 1, 3], structure: segment.id })
    if ((segment.membrane ?? 0) >= 0.25) {
      const fan = tailLength * segment.length * segment.membrane! * 0.28
      const side = segment.yaw < 0 ? -1 : 1
      const lift = role === 'ala' ? fan * 0.45 : 0
      membranes.push({ kind: role === 'ala' ? 'ala' : 'aleta', points: [
        place(start), place(end), place({ ...end, y: end.y + side * fan, z: end.z + lift }),
        place({ ...start, y: start.y + side * fan * 0.45, z: start.z + lift * 0.45 }),
      ] })
    }
    if (segment.flexibility <= 0) continue
    connectors.push({ id: original ? 'hinge' : 'joint-' + segment.id, name: `Articulación · ${label}`, region,
      points: [place({ ...start, z: start.z - thickness * 0.28 }), place({ ...start, z: start.z + thickness * 0.28 })],
      radius: thickness * 0.7, loci: [3], tissue: 'joint', structure: segment.id })
    const parent = segment.parent === null ? undefined : posed.get(segment.parent)
    const base = parent ? interpolateBodyPoint(parent.start, start, 0.72)
      : interpolateBodyPoint(start, point(torsoLength, 0, 0), 0.18)
    const distal = interpolateBodyPoint(start, end, 0.35)
    connectors.push({ id: original ? 'spring' : 'ligament-' + segment.id, name: `Ligamento · ${label}`, region,
      points: [base, start, distal].map((p) => place({ ...p, z: p.z + thickness * 0.75 })),
      radius: thickness * 0.16, loci: [1, 3], tissue: 'ligament', structure: segment.id })
  }
  const muscles: Bone[] = body.muscles.flatMap((muscle) => {
    const part = posed.get(muscle.segment)
    if (!part) return []
    const parent = part.segment.parent === null ? undefined : posed.get(part.segment.parent)
    const start = parent ? interpolateBodyPoint(parent.start, parent.end, muscle.from)
      : point(torsoLength * muscle.from, 0, 0)
    const end = interpolateBodyPoint(part.start, part.end, muscle.to)
    const thickness = tailLength * part.segment.radius
    const lateral = thickness * 1.25 * muscle.side
    const anchor = (p: Point3) => place({ ...p, y: p.y + lateral, z: p.z + thickness * 0.42 })
    return [{ id: muscle.id, name: muscle.id === 'swimmer' ? 'Músculo caudal' : `Músculo · ${muscle.id}`,
      region: muscle.segment === 'rudder' ? 'tail' : 'limbs', points: [anchor(start), anchor(end)],
      radius: thickness * (0.13 + muscle.strength * 0.22), loci: [4], tissue: 'muscle', structure: muscle.id }]
  })
  const skin: SkinSection[] = [
    { center: at(0), breadth: width * 0.24, height: height * 0.28 },
    { center: at(0.18), breadth: width * 0.76, height: height * 0.82 },
    { center: at(0.44), breadth: width, height },
    { center: at(0.68), breadth: width * 0.89, height: height * 0.86 },
    { center: at(0.89), breadth: width * 0.56, height: height * 0.59 },
    { center: at(1), breadth: 0, height: 0 },
  ]
  return { length, torsoLength, torsoWidth: width * 2, footprint: Math.max(length, extent.span * baseline),
    vertebrae: 0, ribs: 0, limbPairs: 0, color: `hsl(${148 + gene(animal, 2) * 32} 55% 64%)`,
    bones, connectors, muscles, skin, membranes }
}

export function buildAnatomy(animal: AnatomicalAnimal, length: number, pose = 0): Anatomy {
  if (isBlob(animal)) return blobAnatomy(animal, length, pose)
  const form = phenotype(animal)
  const segmentation = gene(animal, 10)
  const thorax = gene(animal, 11)
  const axial = gene(animal, 12)
  const joint = gene(animal, 13)
  const density = gene(animal, 14)
  const distal = gene(animal, 15)
  const vertebrae = 5 + Math.round(segmentation * 6)
  const ribs = Math.min(vertebrae - 1, 3 + Math.round(thorax * 4))
  const width = length * (0.070 + 0.075 * form.bodyRatio + 0.085 * thorax)
  const height = width * (0.59 + thorax * 0.30)
  const thickness = length * (0.007 + density * 0.014)
  const shoulder = length * (0.23 - axial * 0.075)
  const pelvis = -length * (0.33 - axial * 0.16)
  const torsoLength = shoulder - pelvis
  const head = length * (0.31 + 0.07 * axial)
  const spineZ = height * 0.48
  const bones: Bone[] = []
  function add(id: string, name: string, region: BoneRegion, points: Point3[], widthFactor: number, loci: number[]) {
    bones.push({ id, name, region, points, radius: thickness * widthFactor, loci: [0, ...loci, 14] })
  }

  const step = torsoLength / vertebrae
  for (let index = 0; index < vertebrae; index++) {
    const x = shoulder - step * (index + 0.5)
    const z = spineZ + Math.sin(Math.PI * (index + 0.5) / vertebrae) * height * 0.12
    add(`vertebra-${index + 1}`, `Vértebra del torso ${index + 1}`, 'torso',
      [point(x - step * 0.42, 0, z), point(x + step * 0.42, 0, z)], 0.76, [10, 12])
  }

  for (const side of [1, -1]) {
    const suffix = side === 1 ? 'd' : 'i'
    const label = side === 1 ? 'derecha' : 'izquierda'
    for (let index = 0; index < ribs; index++) {
      const t = (index + 0.6) / (ribs + 0.4)
      const x = shoulder - torsoLength * (0.06 + t * 0.78)
      const curve = width * (0.48 + 0.44 * Math.sin(Math.PI * t))
      const sweep = length * (0.026 + thorax * 0.027)
      add(`rib-${index + 1}-${suffix}`, `Costilla ${label} ${index + 1}`, 'torso', [
        point(x, 0, spineZ), point(x - sweep * 0.35, side * curve * 0.68, height * 0.34),
        point(x - sweep, side * curve, -height * 0.12),
        point(x - sweep * 1.32, side * curve * 0.53, -height * 0.65),
      ], 0.33, [10, 11, 12])
    }

    add(`jaw-${suffix}`, `Mandíbula ${label}`, 'head', [
      point(head - length * 0.05, side * width * 0.39, -height * 0.14),
      point(length * 0.46, side * width * 0.23, -height * 0.38),
      point(length * 0.48, 0, -height * 0.33),
    ], 0.54, [4, 12])

    for (let index = 0; index < form.appendages; index++) {
      const t = form.appendages === 1 ? 0.37 : index / (form.appendages - 1)
      const x = shoulder - torsoLength * (0.08 + t * 0.80)
      const spread = length * form.limbLength * (0.33 + joint * 0.21)
      const upper = 0.67 - distal * 0.34
      const socket = point(x, side * width * 0.65, -height * 0.09)
      const knee = point(x - spread * (0.36 - t * 0.30), side * (width * 0.65 + spread * upper), -height * (0.44 + joint * 0.44))
      const foot = point(x + spread * (0.28 + joint * 0.24 - t * 0.44), side * (width * 0.65 + spread), -height * (1.28 + distal * 0.42))
      const prefix = `limb-${index + 1}-${suffix}`
      add(`${prefix}-girdle`, `Cintura ${label} ${index + 1}`, 'limbs', [point(x, 0, spineZ), socket], 0.53, [1, 11])
      add(`${prefix}-upper`, `Hueso proximal · extremidad ${label} ${index + 1}`, 'limbs', [socket, knee], 0.62, [1, 11, 13, 15])
      add(`${prefix}-lower`, `Hueso distal · extremidad ${label} ${index + 1}`, 'limbs', [knee, foot], 0.47, [1, 11, 13, 15])
    }
  }

  add('sternum', 'Esternón', 'torso', [point(pelvis + torsoLength * 0.22, 0, -height * 0.62),
    point(shoulder - torsoLength * 0.09, 0, -height * 0.56)], 0.47, [11, 12])
  add('neck', 'Vértebras cervicales', 'head', [point(shoulder, 0, spineZ), point(head, 0, height * 0.37)], 0.82, [12])
  add('skull', 'Cráneo', 'head', [point(head - length * 0.022, 0, height * 0.28),
    point(head + length * 0.044, 0, height * 0.52), point(length * 0.475, 0, height * 0.06)], 1.70, [4, 12])

  const tailCount = 4 + Math.round(axial * 5)
  const tailStep = (pelvis + length * 0.5) / tailCount
  for (let index = 0; index < tailCount; index++) {
    const t = index / tailCount
    const x = pelvis - index * tailStep
    add(`tail-${index + 1}`, `Vértebra caudal ${index + 1}`, 'tail', [
      point(x - tailStep * 0.10, 0, spineZ * (1 - t)), point(x - tailStep * 0.91, 0, spineZ * (1 - t - 1 / tailCount)),
    ], (1 - t) * 0.54 + 0.16, [12])
  }

  const skin: SkinSection[] = [
    { center: point(-length / 2), breadth: 0, height: 0 },
    { center: point(pelvis - tailStep, 0, spineZ * 0.46), breadth: width * 0.20, height: height * 0.23 },
    { center: point(pelvis, 0, height * 0.10), breadth: width * 0.63, height: height * 0.68 },
    { center: point(pelvis + torsoLength * 0.27), breadth: width * 0.90, height: height * 0.97 },
    { center: point(shoulder - torsoLength * 0.33), breadth: width, height },
    { center: point(shoulder), breadth: width * 0.78, height: height * 0.83 },
    { center: point((shoulder + head) / 2, 0, height * 0.02), breadth: width * 0.34, height: height * 0.56 },
    { center: point(head, 0, height * 0.08), breadth: width * 0.57, height: height * 0.69 },
    { center: point(length * 0.46), breadth: width * 0.37, height: height * 0.45 },
    { center: point(length / 2), breadth: 0, height: 0 },
  ]
  return { length, torsoLength, torsoWidth: width * 2, vertebrae, ribs, limbPairs: form.appendages, color: form.color, bones, skin }
}
