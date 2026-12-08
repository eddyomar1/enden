import type { Anatomy, Bone, Point3 } from '../simulation/anatomy.ts'

export type AnatomyLayer = 'body' | 'xray' | 'bones'
export type AnatomyCamera = { yaw: number; tilt: number; zoom: number }
type ProjectedPoint = { x: number; y: number; depth: number }
type ProjectedBone = { bone: Bone; points: ProjectedPoint[] }

export const defaultAnatomyCamera: AnatomyCamera = { yaw: -0.23, tilt: 0.94, zoom: 1 }

function path(ctx: CanvasRenderingContext2D, points: ProjectedPoint[]) {
  ctx.beginPath()
  ctx.moveTo(points[0].x, points[0].y)
  for (const point of points.slice(1)) ctx.lineTo(point.x, point.y)
}

function stroke(ctx: CanvasRenderingContext2D, points: ProjectedPoint[], color: string, width: number) {
  path(ctx, points)
  ctx.strokeStyle = color
  ctx.lineWidth = width
  ctx.stroke()
}

function depthOf(points: ProjectedPoint[]) {
  return points.reduce((sum, point) => sum + point.depth, 0) / points.length
}

export function renderAnatomy(ctx: CanvasRenderingContext2D, anatomy: Anatomy, options: {
  width: number; height: number; reference: number; camera: AnatomyCamera; layer: AnatomyLayer; selected?: string; ruler?: boolean
}) {
  const { width, height, reference, camera, layer, selected, ruler } = options
  const scale = Math.min(width * 0.79, height * 1.37) / reference * camera.zoom
  const cosYaw = Math.cos(camera.yaw)
  const sinYaw = Math.sin(camera.yaw)
  const cosTilt = Math.cos(camera.tilt)
  const sinTilt = Math.sin(camera.tilt)

  function project(point: Point3): ProjectedPoint {
    const side = point.x * sinYaw + point.y * cosYaw
    return {
      x: width / 2 + (point.x * cosYaw - point.y * sinYaw) * scale,
      y: height * 0.46 - (point.z * cosTilt + side * sinTilt) * scale,
      depth: point.z * sinTilt - side * cosTilt,
    }
  }

  const projected: ProjectedBone[] = [...anatomy.bones, ...(anatomy.connectors ?? []), ...(anatomy.muscles ?? [])]
    .map((bone) => ({ bone, points: bone.points.map(project) }))
  const opacity = ctx.globalAlpha
  ctx.save()
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  if (layer !== 'bones') {
    const surface: { depth: number; draw: () => void }[] = []
    const sides = 20
    const rings = anatomy.skin.map(({ center, breadth, height: radius }) => Array.from({ length: sides }, (_, index) => {
      const angle = index * Math.PI * 2 / sides
      return project({ x: center.x, y: center.y + Math.cos(angle) * breadth, z: center.z + Math.sin(angle) * radius })
    }))
    for (let index = 0; index < rings.length - 1; index++) {
      for (let side = 0; side < sides; side++) {
        const next = (side + 1) % sides
        const points = [rings[index][side], rings[index][next], rings[index + 1][next], rings[index + 1][side]]
        const shade = 0.16 + (1 - Math.sin((side + 0.5) * Math.PI * 2 / sides)) * 0.21
        surface.push({ depth: depthOf(points), draw: () => {
          path(ctx, points)
          ctx.closePath()
          ctx.fillStyle = anatomy.color
          ctx.fill()
          ctx.fillStyle = `rgba(12, 26, 22, ${shade})`
          ctx.fill()
        } })
      }
    }
    for (const membrane of anatomy.membranes ?? []) {
      const points = membrane.points.map(project)
      surface.push({ depth: depthOf(points), draw: () => {
        path(ctx, points)
        ctx.closePath()
        ctx.fillStyle = membrane.kind === 'ala' ? 'rgba(163, 227, 205, 0.72)' : 'rgba(117, 201, 184, 0.72)'
        ctx.fill()
        ctx.strokeStyle = '#426d62'
        ctx.lineWidth = 1
        ctx.stroke()
      } })
    }
    for (const { bone, points } of projected) {
      if (bone.skinRadius === undefined && (bone.region !== 'limbs' || bone.tissue || bone.id.endsWith('girdle'))) continue
      const diameter = bone.skinRadius === undefined ? bone.radius * 4 : bone.skinRadius * 2
      surface.push({ depth: depthOf(points), draw: () => {
        stroke(ctx, points, '#253c34', Math.max(2.5, diameter * scale * 1.3))
        stroke(ctx, points, anatomy.color, Math.max(1.4, diameter * scale))
      } })
    }
    const head = anatomy.skin[anatomy.skin.length - 2]
    for (const side of [-1, 1]) {
      const eye = project({ x: head.center.x, y: side * head.breadth * 0.69, z: head.height * 0.75 })
      surface.push({ depth: eye.depth, draw: () => {
        ctx.beginPath()
        ctx.arc(eye.x, eye.y, Math.max(1, anatomy.length * scale * 0.011), 0, Math.PI * 2)
        ctx.fillStyle = '#263630'
        ctx.fill()
      } })
    }
    ctx.globalAlpha = opacity * (layer === 'body' ? 1 : 0.23)
    surface.sort((a, b) => a.depth - b.depth).forEach(({ draw }) => draw())
    ctx.globalAlpha = opacity
  }

  if (layer !== 'body') {
    const ordered = projected.slice().sort((a, b) => depthOf(a.points) - depthOf(b.points))
    function drawBone({ bone, points }: ProjectedBone, marked: boolean) {
      const diameter = Math.max(1.25, bone.radius * scale * 2)
      stroke(ctx, points, marked ? '#455d34' : '#696756', diameter + (marked ? 4 : 1.3))
      const light = depthOf(points) / Math.max(1, anatomy.torsoWidth)
      const color = bone.tissue === 'joint' ? '#91c8ec' : bone.tissue === 'ligament' ? '#75e8bb'
        : bone.tissue === 'muscle' ? '#ed998c' : light > 0 ? '#ebdfba' : '#b9af93'
      if (bone.tissue === 'ligament') ctx.setLineDash([3, 2])
      stroke(ctx, points, marked ? '#dfffaa' : color, diameter)
      if (bone.tissue === 'ligament') ctx.setLineDash([])
    }
    const visible = ordered.filter(({ bone }) => layer === 'xray' || bone.tissue !== 'muscle' || bone.id === selected)
    visible.forEach((entry) => drawBone(entry, false))
    const marked = visible.find(({ bone }) => bone.id === selected)
    if (marked) drawBone(marked, true)
  }

  if (ruler) {
    const label = scale > width * 0.4 ? '5 mm' : '1 cm'
    const end = 14 + (label === '5 mm' ? scale / 2 : scale)
    const y = height - 14
    ctx.strokeStyle = '#bcc9b4'
    ctx.lineWidth = 1
    ctx.beginPath()
    ctx.moveTo(14, y - 3)
    ctx.lineTo(14, y)
    ctx.lineTo(end, y)
    ctx.lineTo(end, y - 3)
    ctx.stroke()
    ctx.font = '10px system-ui'
    ctx.fillStyle = '#d7ddce'
    ctx.fillText(label, 14, y - 6)
  }
  ctx.restore()
  return layer === 'body' ? [] : projected.filter(({ bone }) => layer === 'xray' || bone.tissue !== 'muscle' || bone.id === selected)
}

export function hitBone(projected: ProjectedBone[], x: number, y: number) {
  let nearest: Bone | undefined
  let minimum = 9
  let front = -Infinity
  for (const { bone, points } of projected) {
    for (let index = 1; index < points.length; index++) {
      const from = points[index - 1]
      const to = points[index]
      const dx = to.x - from.x
      const dy = to.y - from.y
      const progress = Math.max(0, Math.min(1, ((x - from.x) * dx + (y - from.y) * dy) / (dx * dx + dy * dy || 1)))
      const distance = Math.hypot(x - from.x - dx * progress, y - from.y - dy * progress)
      const depth = from.depth + (to.depth - from.depth) * progress
      if (distance < minimum || (distance === minimum && depth > front)) {
        minimum = distance
        front = depth
        nearest = bone
      }
    }
  }
  return nearest
}
