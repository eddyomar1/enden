export type BodyPoint = { x: number; y: number; z: number }

export type BodySegment = {
  id: string
  parent: string | null
  anchor: number
  length: number
  radius: number
  yaw: number
  pitch: number
  flexibility: number
  membrane?: number
  support?: number
  point?: number
}

export type BodyMuscle = {
  id: string
  segment: string
  from: number
  to: number
  side: -1 | 1
  strength: number
  phase: number
}

export type BlobBody = {
  segments: readonly BodySegment[]
  muscles: readonly BodyMuscle[]
}

export type BodyChange = {
  kind: 'split' | 'duplicate' | 'move' | 'remove' | 'shape' | 'specialize' | 'muscle-add' | 'muscle-remove' | 'muscle-tune'
  part: string
}

export type BodyPerformance = { speed: number; energy: number; mass: number; maintenance: number }

export const ancestralBlobBody: BlobBody = {
  segments: [{ id: 'rudder', parent: null, anchor: 0, length: 1, radius: 0.08, yaw: 0, pitch: 0, flexibility: 1 }],
  muscles: [{ id: 'swimmer', segment: 'rudder', from: 0.25, to: 0.45, side: 1, strength: 1, phase: 0 }],
}

export const maxBodySegments = 12
export const maxBodyMuscles = 24

export type AppendageCapabilities = { fins: number; legs: number; wings: number; spikes: number;
  canWalk: boolean; canFly: boolean; jumpRangeKm: number }

const appendageCache = new WeakMap<BlobBody, AppendageCapabilities>()
export function appendageCapabilities(body: BlobBody): AppendageCapabilities {
  const cached = appendageCache.get(body)
  if (cached) return cached
  let fins = 0
  let spikes = 0
  const legs = [0, 0]
  const wings = [0, 0]
  for (const segment of body.segments) {
    if (segment.id === 'rudder') continue
    const muscle = body.muscles.filter((entry) => entry.segment === segment.id)
      .reduce((sum, entry) => sum + entry.strength, 0)
    const actuation = Math.min(1.5, muscle / 1.2)
    const lateral = Math.abs(Math.sin(segment.yaw))
    const membrane = segment.membrane ?? 0
    const support = segment.support ?? 0
    const side = segment.yaw < 0 ? 0 : 1
    fins += membrane * segment.flexibility * (0.4 + actuation) * lateral * segment.length
    legs[side] += support * (1 - membrane * 0.5) * (0.4 + actuation)
      * (segment.pitch < 0 ? 1 : 0.35) * segment.length
    wings[side] += membrane * (0.3 + support * 0.7) * (0.4 + actuation)
      * lateral * Math.max(0, segment.pitch + 0.5) * segment.length
    spikes += (segment.point ?? 0) * support * segment.length * (0.3 + actuation)
  }
  const result = { fins, legs: legs[0] + legs[1], wings: 2 * Math.min(...wings), spikes,
    canWalk: Math.min(...legs) >= 0.22, canFly: Math.min(...wings) >= 0.18,
    jumpRangeKm: Math.min(...legs) >= 0.22 ? 0.03 + 0.12 * Math.min(1, legs[0] + legs[1]) : 0 }
  appendageCache.set(body, result)
  return result
}

export function appendageRole(segment: BodySegment) {
  if ((segment.point ?? 0) >= 0.6 && (segment.support ?? 0) >= 0.3) return 'aguijón'
  if ((segment.membrane ?? 0) >= 0.5 && (segment.support ?? 0) >= 0.3 && segment.pitch > 0.05) return 'ala'
  if ((segment.support ?? 0) >= 0.5 && segment.pitch < 0) return 'pierna'
  if ((segment.membrane ?? 0) >= 0.35) return 'aleta'
  return 'extremidad'
}

const tau = Math.PI * 2
const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value))
const pick = <T>(items: readonly T[], random: () => number) => items[Math.floor(random() * items.length)]

function descendants(body: BlobBody, id: string) {
  const selected = new Set([id])
  for (const segment of body.segments) {
    if (segment.parent !== null && selected.has(segment.parent)) selected.add(segment.id)
  }
  return selected
}

// Keep parents before children so a pose and a subtree can be evaluated in one pass.
function orderSegments(segments: readonly BodySegment[]) {
  const children = new Map<string | null, BodySegment[]>()
  for (const segment of segments) {
    const siblings = children.get(segment.parent) ?? []
    siblings.push(segment)
    children.set(segment.parent, siblings)
  }
  const ordered: BodySegment[] = []
  function append(parent: string | null) {
    for (const segment of children.get(parent) ?? []) {
      ordered.push(segment)
      append(segment.id)
    }
  }
  append(null)
  return ordered
}

export function crossBlobBodies(first: BlobBody, second: BlobBody, random: () => number): BlobBody {
  if (first === second) return first
  const [base, donor] = random() < 0.5 ? [first, second] : [second, first]
  const present = new Map(base.segments.map((segment) => [segment.id, segment]))
  const candidate = pick(donor.segments.filter((segment) => segment.parent === null || present.has(segment.parent)), random)
  if (!candidate) return base

  if (present.has(candidate.id)) {
    // A homologous segment can exchange its dimensions and muscles without rewiring the recipient.
    const adopted = donor.muscles.filter((muscle) => muscle.segment === candidate.id)
    const adoptedIds = new Set(adopted.map((muscle) => muscle.id))
    const remaining = base.muscles.filter((muscle) => muscle.segment !== candidate.id && !adoptedIds.has(muscle.id))
    if (remaining.length + adopted.length > maxBodyMuscles) return base
    const segments = base.segments.map((segment) =>
      segment.id === candidate.id ? { ...candidate, parent: segment.parent, anchor: segment.anchor } : segment)
    return { segments, muscles: [...remaining, ...adopted] }
  }

  const branch = descendants(donor, candidate.id)
  const segments = donor.segments.filter((segment) => branch.has(segment.id))
  const existingMuscles = new Set(base.muscles.map((muscle) => muscle.id))
  const muscles = donor.muscles.filter((muscle) => branch.has(muscle.segment) && !existingMuscles.has(muscle.id))
  if (base.segments.length + segments.length > maxBodySegments || base.muscles.length + muscles.length > maxBodyMuscles
    || segments.some((segment) => present.has(segment.id))) return base
  return { segments: [...base.segments, ...segments], muscles: [...base.muscles, ...muscles] }
}

export function mutateBlobBody(body: BlobBody, random: () => number, newId: () => string): { body: BlobBody; change: BodyChange } {
  const movable = body.segments.filter((segment) => segment.id !== 'rudder')
  const operations: BodyChange['kind'][] = ['shape']
  if (body.segments.length < maxBodySegments) operations.push('duplicate', 'split', 'split')
  if (movable.length) operations.push('move', 'remove')
  if (movable.length) operations.push('specialize', 'specialize')
  if (body.muscles.length < maxBodyMuscles) operations.push('muscle-add', 'muscle-add')
  if (body.muscles.length) operations.push('muscle-tune', 'muscle-remove')
  const kind = pick(operations, random)
  let segments = body.segments
  let muscles = body.muscles
  let part: string

  if (kind === 'specialize') {
    const segment = pick(movable, random)
    part = segment.id
    const trait = pick(['membrane', 'support', 'point'] as const, random)
    segments = segments.map((entry) => entry.id === part
      ? { ...entry, [trait]: clamp((entry[trait] ?? 0) + (random() - 0.15) * 0.6, 0, 1) } : entry)
  } else if (kind === 'muscle-add') {
    const segment = pick(segments, random)
    part = newId()
    muscles = [...muscles, { id: part, segment: segment.id, from: 0.2 + random() * 0.65,
      to: 0.2 + random() * 0.65, side: random() < 0.5 ? -1 : 1, strength: 0.3 + random() * 0.8, phase: random() * tau }]
  } else if (kind === 'muscle-remove' || kind === 'muscle-tune') {
    const target = pick(muscles, random)
    part = target.id
    muscles = kind === 'muscle-remove' ? muscles.filter((muscle) => muscle.id !== part) : muscles.map((muscle) =>
      muscle.id === part ? { ...muscle,
        from: clamp(muscle.from + (random() - 0.5) * 0.28, 0.05, 0.95),
        to: clamp(muscle.to + (random() - 0.5) * 0.28, 0.05, 0.95),
        strength: clamp(muscle.strength * (0.8 + 0.4 * random()), 0.05, 3),
        phase: (muscle.phase + (random() - 0.5) * 1.3 + tau) % tau,
      } : muscle)
  } else {
    const target = pick(kind === 'move' || kind === 'remove' ? movable : segments, random)
    part = target.id
    if (kind === 'remove') {
      const branch = descendants(body, part)
      segments = segments.filter((segment) => !branch.has(segment.id))
      muscles = muscles.filter((muscle) => !branch.has(muscle.segment))
    } else if (kind === 'move') {
      const branch = descendants(body, part)
      const parents = [null, ...segments.filter((segment) => !branch.has(segment.id)).map((segment) => segment.id)]
      const parent = pick(parents, random)
      segments = orderSegments(segments.map((segment) =>
        segment.id === part ? { ...segment, parent, anchor: random(), yaw: (random() - 0.5) * Math.PI } : segment))
    } else if (kind === 'split') {
      part = newId()
      const distal: BodySegment = { ...target, id: part, parent: target.id, anchor: 1,
        length: target.length * 0.5, yaw: 0, pitch: 0, flexibility: 0.35 + random() * 0.45 }
      segments = orderSegments([...segments.map((segment) => {
        if (segment.id === target.id) return { ...segment, length: segment.length * 0.5 }
        if (segment.parent !== target.id) return segment
        return segment.anchor >= 0.5
          ? { ...segment, parent: part, anchor: segment.anchor * 2 - 1 }
          : { ...segment, anchor: segment.anchor * 2 }
      }), distal])
      const actuator = muscles.find((muscle) => muscle.segment === target.id)
      if (actuator && muscles.length < maxBodyMuscles) {
        muscles = [...muscles, { ...actuator, id: newId(), segment: part,
          phase: (actuator.phase + 0.25 + random() * 0.9) % tau, strength: actuator.strength * 0.65 }]
      }
    } else if (kind === 'duplicate') {
      part = newId()
      const parent = pick([null, ...segments.map((segment) => segment.id)], random)
      segments = [...segments, { ...target, id: part, parent, anchor: random(),
        length: target.length * (0.5 + random() * 0.4), yaw: (random() < 0.5 ? -1 : 1) * (0.3 + random() * 1.4),
        pitch: (random() - 0.5) * 0.8,
        membrane: clamp((target.membrane ?? 0) + random() * 0.65, 0, 1),
        support: clamp((target.support ?? 0) + random() * 0.65, 0, 1),
        point: clamp((target.point ?? 0) + random() * 0.65, 0, 1) }]
      const actuator = muscles.find((muscle) => muscle.segment === target.id)
      if (actuator && muscles.length < maxBodyMuscles) {
        muscles = [...muscles, { ...actuator, id: newId(), segment: part, phase: (actuator.phase + random() * tau) % tau }]
      }
    } else {
      segments = segments.map((segment) => segment.id === part ? { ...segment,
        length: clamp(segment.length * (0.8 + random() * 0.4), 0.04, 2),
        radius: clamp(segment.radius * (0.8 + random() * 0.4), 0.025, 0.22),
        yaw: clamp(segment.yaw + (random() - 0.5) * 0.4, -2.4, 2.4),
        pitch: clamp(segment.pitch + (random() - 0.5) * 0.3, -1.2, 1.2),
        flexibility: clamp(segment.flexibility + (random() - 0.5) * 0.32, 0, 1),
      } : segment)
    }
  }
  return { body: { segments, muscles }, change: { kind, part } }
}

export function interpolateBodyPoint(start: BodyPoint, end: BodyPoint, t: number): BodyPoint {
  return { x: start.x + (end.x - start.x) * t, y: start.y + (end.y - start.y) * t, z: start.z + (end.z - start.z) * t }
}

type PlacedSegment = { segment: BodySegment; start: BodyPoint; end: BodyPoint; yaw: number; pitch: number; effort: number }

const actuators = new WeakMap<BlobBody, Map<string, readonly BodyMuscle[]>>()
function muscleGroups(body: BlobBody) {
  const cached = actuators.get(body)
  if (cached) return cached
  const groups = new Map<string, BodyMuscle[]>()
  for (const muscle of body.muscles) {
    const list = groups.get(muscle.segment) ?? []
    list.push(muscle)
    groups.set(muscle.segment, list)
  }
  actuators.set(body, groups)
  return groups
}

export function poseBlobBody(body: BlobBody, phase: number, tailLength: number, torsoLength: number, swing: number) {
  const placed = new Map<string, PlacedSegment>()
  const muscles = muscleGroups(body)
  for (const segment of body.segments) {
    const parent = segment.parent === null ? undefined : placed.get(segment.parent)
    const start = parent ? interpolateBodyPoint(parent.start, parent.end, segment.anchor)
      : { x: torsoLength * segment.anchor, y: 0, z: 0 }
    // Muscles on opposite sides pull in opposite directions, with leverage from their anchors.
    let torque = 0
    let effort = 0
    if (swing !== 0) {
      for (const muscle of muscles.get(segment.id) ?? []) {
        const contraction = muscle.strength * Math.sin(phase + muscle.phase)
        const lever = (0.5 + muscle.from + muscle.to) / 1.2
        torque += contraction * lever * muscle.side
        effort += contraction ** 2
      }
    }
    const bending = swing * segment.flexibility * Math.tanh(torque) / Math.tanh(1)
    const yaw = (parent?.yaw ?? 0) + segment.yaw + bending
    const pitch = clamp((parent?.pitch ?? 0) + segment.pitch, -1.45, 1.45)
    const length = tailLength * segment.length
    const end = { x: start.x - length * Math.cos(yaw) * Math.cos(pitch),
      y: start.y + length * Math.sin(yaw) * Math.cos(pitch), z: start.z + length * Math.sin(pitch) }
    placed.set(segment.id, { segment, start, end, yaw, pitch, effort })
  }
  return placed
}

export function blobBodyExtent(body: BlobBody, tailFraction: number) {
  let min = 0
  let max = 1 - tailFraction
  let span = 0
  for (const { start, end, segment } of poseBlobBody(body, 0, tailFraction, 1 - tailFraction, 0).values()) {
    min = Math.min(min, start.x, end.x)
    max = Math.max(max, start.x, end.x)
    span = Math.max(span, Math.hypot(start.y, start.z), Math.hypot(end.y, end.z) + tailFraction * segment.radius)
  }
  return { length: max - min, center: (min + max) / 2, span: span * 2 }
}

function measureCycle(body: BlobBody) {
  const steps = 16
  let drive = 0
  let effort = 0
  let previous = poseBlobBody(body, 0, 1, 1, 0.72)
  for (let step = 1; step <= steps; step++) {
    const next = poseBlobBody(body, step * tau / steps, 1, 1, 0.72)
    for (const [id, part] of next) {
      const before = previous.get(id)!
      const first = interpolateBodyPoint(before.start, before.end, 0.5)
      const second = interpolateBodyPoint(part.start, part.end, 0.5)
      const sweep = Math.hypot(second.y - first.y, second.z - first.z) * steps / tau
      const alignment = Math.abs(Math.cos(part.yaw) * Math.cos(part.pitch))
      drive += sweep ** 2 * part.segment.radius * part.segment.length * alignment
      effort += part.effort
    }
    previous = next
  }
  const drag = body.segments.reduce((sum, segment) => sum + segment.radius * segment.length
    + (segment.membrane ?? 0) * segment.length ** 2 * 0.05, 0)
  const tissue = body.segments.reduce((sum, segment) => sum + segment.radius ** 2 * segment.length
    + (segment.membrane ?? 0) * segment.length ** 2 * 0.004
    + (segment.support ?? 0) * segment.length * 0.004
    + (segment.point ?? 0) * segment.length * 0.001, 0)
    + body.muscles.reduce((sum, muscle) => sum + 0.0016 * muscle.strength, 0)
  return { drive, effort, drag, tissue }
}

const ancestralCycle = measureCycle(ancestralBlobBody)
const performanceCache = new WeakMap<BlobBody, BodyPerformance>()

function measurePerformance(body: BlobBody): BodyPerformance {
  const cycle = measureCycle(body)
  const drag = (0.14 + cycle.drag) / (0.14 + ancestralCycle.drag)
  const drive = Math.sqrt(cycle.drive / ancestralCycle.drive / drag)
  const speed = clamp(0.46 + 0.54 * drive, 0.40, 1.85)
  const energy = clamp((0.70 + 0.30 * cycle.effort / ancestralCycle.effort) * drag ** 0.35 / speed, 0.55, 2.9)
  const extraTissue = cycle.tissue / ancestralCycle.tissue - 1
  return { speed, energy, mass: 1 + 0.18 * extraTissue, maintenance: 0.32 * extraTissue }
}

// This estimates the effect of a stroke; it does not solve fluid flow.
export function blobBodyPerformance(body: BlobBody) {
  const cached = performanceCache.get(body)
  if (cached) return cached
  const measured = measurePerformance(body)
  performanceCache.set(body, measured)
  return measured
}

export const bodyChangeLabels: Record<BodyChange['kind'], string> = {
  split: 'División de un segmento',
  duplicate: 'Duplicación de un segmento',
  move: 'Cambio de unión de un segmento',
  remove: 'Pérdida de un segmento',
  shape: 'Cambio de forma de un segmento',
  specialize: 'Cambio de superficie, apoyo o punta de una extremidad',
  'muscle-add': 'Aparición de un músculo',
  'muscle-remove': 'Pérdida de un músculo',
  'muscle-tune': 'Cambio de anclaje y activación muscular',
}
