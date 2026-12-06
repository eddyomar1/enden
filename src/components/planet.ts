import { PLANET_RADIUS_KM } from '../simulation/scale.ts'
import { clamp, WORLD_HEIGHT, WORLD_WIDTH, wrapLongitude } from '../simulation/terrain.ts'
import type { Point } from '../simulation/terrain.ts'
import type { Camera } from './atlas.ts'

type Vector = [number, number, number]
const fov = 0.42

function dot(a: Vector, b: Vector) {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
}

export function globeDirection({ x, y }: Point): Vector {
  const longitude = x / WORLD_WIDTH * Math.PI * 2
  const vertical = 1 - 2 * y / WORLD_HEIGHT
  const horizontal = Math.sqrt(Math.max(0, 1 - vertical * vertical))
  return [Math.cos(longitude) * horizontal, vertical, Math.sin(longitude) * horizontal]
}

export function globePoint([x, y, z]: Vector): Point {
  return { x: wrapLongitude(Math.atan2(z, x) / (Math.PI * 2) * WORLD_WIDTH), y: (1 - clamp(y, -1, 1)) * WORLD_HEIGHT / 2 }
}

export function globeView(camera: Camera, width: number, height: number, radiusKm = PLANET_RADIUS_KM) {
  const outward = globeDirection(camera.center)
  const longitude = camera.center.x / WORLD_WIDTH * Math.PI * 2
  const horizontal = Math.hypot(outward[0], outward[2])
  const right: Vector = [-Math.sin(longitude), 0, Math.cos(longitude)]
  const up: Vector = [-Math.cos(longitude) * outward[1], horizontal, -Math.sin(longitude) * outward[1]]
  const distance = 2.05 / camera.scale + 1
  const position = outward.map((v) => v * distance) as Vector
  const focalLength = Math.min(width, height) / (2 * fov)
  return { outward, right, up, position, distance, width, height, focalLength, radiusKm }
}

type View = ReturnType<typeof globeView>

export function project(view: View, point: Point) {
  const vector = globeDirection(point)
  const facing = dot(vector, view.outward)
  if (facing * view.distance < 1) return
  const depth = (view.distance - 1) + (1 - facing)
  const pxPerUnit = view.focalLength / depth
  const x = view.width / 2 + dot(vector, view.right) * pxPerUnit
  const y = view.height / 2 - dot(vector, view.up) * pxPerUnit
  if (x < -22 || x > view.width + 22 || y < -22 || y > view.height + 22) return
  return { x, y, pxPerMeter: pxPerUnit / (view.radiusKm * 1000) }
}

export function pickSurface(view: View, x: number, y: number) {
  const dx = (x - view.width / 2) / view.focalLength
  const dy = (view.height / 2 - y) / view.focalLength
  const ray = view.outward.map((v, i) => -v + view.right[i] * dx + view.up[i] * dy) as Vector
  const a = dot(ray, ray)
  const b = dot(view.position, ray)
  const c = (view.distance - 1) * (view.distance + 1)
  const discriminant = b * b - a * c
  if (discriminant < 0) return
  const depth = c / (-b + Math.sqrt(discriminant))
  return globePoint(view.position.map((v, i) => v + ray[i] * depth) as Vector)
}

const vertex = `#version 300 es
in vec2 corner;
out vec2 screen;
void main() {
  screen = corner;
  gl_Position = vec4(corner, 0.0, 1.0);
}`

const fragment = `#version 300 es
precision highp float;
in vec2 screen;
out vec4 color;
uniform sampler2D atlas;
uniform vec3 outward, rightAxis, upAxis;
uniform float distanceToCenter;
uniform vec2 viewExtent;

void main() {
  vec2 p = screen * viewExtent;
  vec3 ray = -outward + p.x * rightAxis + p.y * upAxis;
  float a = 1.0 + dot(p,p);
  float c = (distanceToCenter - 1.0) * (distanceToCenter + 1.0);
  float disc = 1.0 - dot(p,p) * c;
  if (disc < 0.0) {
    float haze = exp(disc * 18.0) * 0.36;
    color = vec4(0.29, 0.65, 0.7, haze);
    return;
  }
  float travel = c / (distanceToCenter + sqrt(disc));
  vec3 point = normalize(distanceToCenter * outward + travel * ray);
  vec2 uv = vec2(fract(atan(point.z, point.x) / 6.28318530718), (1.0 - point.y) * 0.5);
  vec3 terrain = texture(atlas, uv).rgb;
  float light = 0.68 + 0.35 * max(0.0, dot(point, normalize(outward + upAxis * 0.7 - rightAxis * 0.55)));
  float edge = pow(1.0 - clamp(sqrt(disc / a), 0.0, 1.0), 3.4);
  color = vec4(terrain * light + vec3(0.16, 0.31, 0.34) * edge, 1.0);
}`

export function createGlobe(canvas: HTMLCanvasElement) {
  const gl = canvas.getContext('webgl2', { alpha: true, antialias: false, premultipliedAlpha: false })
  if (!gl) throw new Error('WebGL 2 no está disponible')
  const program = gl.createProgram()
  for (const [kind, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]] as const) {
    const shader = gl.createShader(kind)!
    gl.shaderSource(shader, source)
    gl.compileShader(shader)
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader) ?? 'Shader inválido')
    gl.attachShader(program, shader)
    gl.deleteShader(shader)
  }
  gl.linkProgram(program)
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program) ?? 'Globo inválido')
  gl.useProgram(program)
  const buffer = gl.createBuffer()
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW)
  const corner = gl.getAttribLocation(program, 'corner')
  gl.vertexAttribPointer(corner, 2, gl.FLOAT, false, 0, 0)
  gl.enableVertexAttribArray(corner)

  const texture = gl.createTexture()
  gl.bindTexture(gl.TEXTURE_2D, texture)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
  const outward = gl.getUniformLocation(program, 'outward')
  const right = gl.getUniformLocation(program, 'rightAxis')
  const up = gl.getUniformLocation(program, 'upAxis')
  const distance = gl.getUniformLocation(program, 'distanceToCenter')
  const extent = gl.getUniformLocation(program, 'viewExtent')
  return {
    texture(surface: HTMLCanvasElement) {
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, surface)
      gl.generateMipmap(gl.TEXTURE_2D)
    },
    paint(view: View) {
      gl.viewport(0, 0, canvas.width, canvas.height)
      gl.uniform3fv(outward, view.outward)
      gl.uniform3fv(right, view.right)
      gl.uniform3fv(up, view.up)
      gl.uniform1f(distance, view.distance)
      gl.uniform2f(extent, view.width / (2 * view.focalLength), view.height / (2 * view.focalLength))
      gl.drawArrays(gl.TRIANGLES, 0, 3)
    },
    dispose() {
      gl.deleteBuffer(buffer)
      gl.deleteProgram(program)
      gl.deleteTexture(texture)
    },
  }
}
