import { useEffect, useRef } from 'react'
import { species } from '../simulation/species.ts'
import { gene } from '../simulation/world.ts'
import { bitColor, isBite } from '../simulation/bite.ts'
import type { Animal, Entity } from '../simulation/world.ts'
import { phenotype } from '../simulation/evolution.ts'
import { buildAnatomy, hasAnatomy } from '../simulation/anatomy.ts'
import { defaultAnatomyCamera, renderAnatomy } from './anatomyScene.ts'

function fill(ctx: CanvasRenderingContext2D, shape: string, color: string | CanvasGradient) {
  ctx.fillStyle = color
  ctx.fill(new Path2D(shape))
}

function line(ctx: CanvasRenderingContext2D, shape: string, color: string, width: number) {
  ctx.strokeStyle = color
  ctx.lineWidth = width
  ctx.lineJoin = 'round'
  ctx.lineCap = 'round'
  ctx.stroke(new Path2D(shape))
}

function basal(ctx: CanvasRenderingContext2D, animal: Animal) {
  const form = phenotype(animal)
  const swimming = animal.species === 'swimmer'
  const length = 51 * form.lengthFactor
  const width = 32 * form.bodyRatio
  const actionColor = form.diet === 'hunter' ? '#eaaa89' : form.diet === 'omnivore' ? '#f8ddaa' : '#c8e3b3'
  ctx.save()
  ctx.translate(153, 76)
  for (const side of [-1, 1]) {
    for (let index = 0; index < form.appendages; index++) {
      const x = length * (0.38 - index * 0.48)
      const base = width * side * 0.78
      const end = base + 42 * form.limbLength * side
      if (swimming) fill(ctx, `M${x + 5} ${base} Q${x - 1} ${end} ${x - 26} ${end} L${x - 15} ${base} Z`, form.color)
      else line(ctx, `M${x} ${base} Q${x - 7} ${end} ${x - 18} ${end}`, form.color, 3.6)
    }
    line(ctx, `M${length * 0.82} ${side * 6} Q${length + 33 * form.antennaLength} ${side * 6} ${length + 49 * form.antennaLength} ${side * 23}`, actionColor, 1.8)
  }
  const skin = ctx.createLinearGradient(0, -width, 0, width)
  skin.addColorStop(0, form.color)
  skin.addColorStop(1, '#47645b')
  ctx.fillStyle = skin
  ctx.beginPath()
  ctx.ellipse(0, 0, length, width, 0, 0, Math.PI * 2)
  ctx.fill()
  for (let index = 0; index < form.markings; index++) {
    const x = -length * 0.65 + index * length * 1.07 / form.markings
    line(ctx, `M${x} ${-width * 0.74} Q${x + 9} 0 ${x} ${width * 0.74}`, '#263c4080', Math.max(1.2, width * 0.19))
  }
  for (const side of [-1, 1]) {
    ctx.fillStyle = '#1f3031'
    ctx.beginPath()
    ctx.arc(length * 0.74, side * 6, 2 + form.antennaLength * 2, 0, Math.PI * 2)
    ctx.fill()
  }
  if (form.diet !== 'grazer') {
    line(ctx, `M${length * 0.93} -4 l9 -5 M${length * 0.93} 4 l9 5`, actionColor, form.diet === 'hunter' ? 3.2 : 1.5)
  }
  ctx.restore()
}

function deer(ctx: CanvasRenderingContext2D) {
  const fur = ctx.createLinearGradient(100, 28, 231, 118)
  fur.addColorStop(0, '#bacd94')
  fur.addColorStop(0.62, '#7b9a61')
  fur.addColorStop(1, '#456044')
  fill(ctx, 'M76 88 Q61 79 55 87 Q67 98 77 96 Q69 108 77 119 L71 146 L82 147 L93 119 Q119 128 143 116 L152 148 L163 148 L158 113 Q178 104 183 83 L191 65 Q204 73 222 65 L235 59 L234 51 L206 43 Q205 33 194 30 Q184 28 173 38 Q155 38 151 46 Q161 56 171 52 L161 68 Q149 80 132 78 Q98 72 76 88 Z', fur)
  fill(ctx, 'M79 112 Q111 128 145 111 L150 120 Q119 136 92 122 Z', '#4d7050')
  fill(ctx, 'M176 69 Q183 59 193 62 L184 84 Q180 94 172 100 L162 104 Q173 86 176 69 Z', '#d7dba180')
  fill(ctx, 'M189 33 Q177 28 161 28 L154 32 Q165 33 177 43 Z', '#9eb781')
  fill(ctx, 'M180 39 Q170 34 163 34 L172 42 Z', '#435b40')
  fill(ctx, 'M227 49 L237 53 L237 59 L230 63 L226 57 Z', '#263a30')
  fill(ctx, 'M202 46 Q207 44 210 47 Q207 51 203 50 Z', '#26382c')
  ctx.fillStyle = '#e7e6ba'
  ctx.fillRect(205, 46, 1.6, 1.6)
  line(ctx, 'M191 31 Q181 19 180 8 M184 22 Q174 20 167 11 M180 14 Q182 6 188 3 M198 34 Q202 20 200 8 M201 21 Q208 17 214 8 M201 15 Q197 10 194 5', '#ced9a5', 2)
  line(ctx, 'M77 97 Q90 87 109 86 M114 86 Q139 88 155 78 M96 112 Q120 117 138 110 M187 69 Q202 67 215 61 M96 118 L86 142 M155 118 L169 141', '#d4deab61', 1.15)
  line(ctx, 'M89 103 L96 100 M99 102 L108 99 M110 104 L127 101 M133 98 L145 94 M155 93 L164 87', '#dbe3b383', 1.05)
}

function hare(ctx: CanvasRenderingContext2D) {
  const fur = ctx.createLinearGradient(95, 37, 221, 132)
  fur.addColorStop(0, '#efc691')
  fur.addColorStop(1, '#8b664a')
  fill(ctx, 'M84 114 Q67 109 62 120 Q65 132 81 127 Q92 143 135 137 L164 135 Q174 141 195 138 Q204 133 193 130 L181 126 Q190 116 188 99 Q213 105 231 94 Q240 87 228 83 L213 76 Q211 67 203 65 Q209 49 210 27 Q212 10 206 12 Q195 14 192 31 L187 58 Q185 41 177 24 Q169 11 164 15 Q160 22 167 44 L174 70 Q161 75 151 86 Q105 81 84 114 Z', fur)
  fill(ctx, 'M193 62 Q198 31 204 24 Q205 40 197 62 Z', '#c680688d')
  fill(ctx, 'M178 63 Q169 46 169 29 Q175 36 184 62 Z', '#c680687b')
  fill(ctx, 'M158 117 Q171 111 187 101 Q191 115 179 128 L185 132 L158 132 Z', '#eec3917d')
  fill(ctx, 'M211 81 Q216 77 220 82 Q217 87 212 86 Z M230 83 Q240 87 232 92 L227 88 Z', '#352c29')
  line(ctx, 'M93 119 Q112 99 135 106 Q145 112 141 126 M110 115 Q125 107 135 115 M218 94 L245 99 M219 91 L243 91', '#f5d5aa80', 1.2)
}

function fern(ctx: CanvasRenderingContext2D) {
  ctx.save()
  ctx.translate(151, 134)
  for (const [turn, length] of [[-1.02, 89], [-0.68, 108], [-0.36, 111], [0.05, 125], [0.49, 105], [0.92, 86], [1.27, 67]]) {
    ctx.save()
    ctx.rotate(turn)
    line(ctx, 'M0 0 Q-12 ' + (-length * 0.42) + ' 4 ' + (-length), '#aacfa4', 1.4)
    for (let step = 1; step < 11; step++) {
      const t = step / 11
      const y = -length * t
      const x = -12 * 2 * (1 - t) * t + 4 * t * t
      const frond = (1 - t) * (19 + length / 14)
      for (const side of [-1, 1]) {
        ctx.save()
        ctx.translate(x, y)
        ctx.scale(side, 1)
        fill(ctx, 'M0 1 Q' + (frond * 0.58) + ' -13 ' + frond + ' -8 Q' + (frond * 0.55) + ' 3 0 1 Z', side === 1 ? '#81af82' : '#bad29b')
        ctx.restore()
      }
    }
    ctx.restore()
  }
  ctx.restore()
}

function heather(ctx: CanvasRenderingContext2D) {
  ctx.save()
  ctx.translate(155, 137)
  for (const [index, turn] of [-0.85, -0.55, -0.34, -0.05, 0.22, 0.47, 0.69, 0.98].entries()) {
    ctx.save()
    ctx.rotate(turn)
    const length = 71 + (1 - Math.abs(turn)) * 58
    line(ctx, 'M0 0 Q-14 -57 1 ' + (-length), '#8da27b', 2)
    for (let step = 1; step < 13; step++) {
      const y = -length * step / 13
      const x = -Math.sin(Math.PI * step / 13) * 7
      const side = step % 2 ? 1 : -1
      line(ctx, 'M' + x + ' ' + y + ' l' + side * (step < 7 ? 9 : 5) + ' -6', '#9bb78b', 1.6)
      if (step < 6) continue
      ctx.fillStyle = (index + step) % 3 === 0 ? '#ffe0a1' : '#cda468'
      ctx.beginPath()
      ctx.ellipse(x + side * 5, y - 6, 2.6, 4.1, side * 0.6, 0, Math.PI * 2)
      ctx.fill()
    }
    ctx.restore()
  }
  ctx.restore()
}

function landPredator(ctx: CanvasRenderingContext2D, id: 'fox' | 'lynx') {
  const fox = id === 'fox'
  const coat = ctx.createLinearGradient(70, 35, 222, 131)
  coat.addColorStop(0, species[id].color)
  coat.addColorStop(1, fox ? '#a25242' : '#97617d')
  fill(ctx, fox
    ? 'M143 89 C103 69 71 81 61 102 Q47 133 14 119 Q40 147 80 128 Q100 108 144 114 Z'
    : 'M113 89 Q79 76 70 91 Q68 103 107 107 Z', coat)
  if (fox) fill(ctx, 'M69 101 Q55 132 14 119 Q35 143 66 132 Q62 116 69 101 Z', '#f2dbc2')
  fill(ctx, 'M95 87 Q113 72 157 80 L186 73 Q193 63 191 57 L190 32 L207 45 L220 34 L221 58 Q227 62 247 72 L247 81 Q227 92 207 86 L195 108 L204 133 L225 136 L222 144 L195 144 L174 112 Q147 122 121 110 L115 137 L130 138 L129 145 L104 145 L99 113 Q85 105 95 87 Z', coat)
  fill(ctx, 'M205 75 Q225 75 247 72 L247 81 Q227 92 207 86 L195 108 L184 113 Z', fox ? '#f1d3ac' : '#f3c5cc')
  fill(ctx, 'M239 70 L249 73 L248 78 L240 79 Z M218 63 Q224 60 227 65 Q223 69 218 67 Z', '#352825')
  if (!fox) {
    line(ctx, 'M190 32 L185 22 M220 34 L225 23', '#e7bdd1', 2)
    line(ctx, 'M112 89 l4 2 m8 1 l4 1 m8 -3 l4 1 m12 3 l4 1 m7 -7 l4 1 m-54 14 l4 1 m15 -1 l4 1 m13 1 l4 1', '#704862', 2.5)
  }
}

function fish(ctx: CanvasRenderingContext2D, id: 'surgeon' | 'grouper' | 'shark') {
  const fin = ctx.createLinearGradient(130, 25, 160, 133)
  fin.addColorStop(0, species[id].color)
  fin.addColorStop(1, id === 'shark' ? '#54558f' : id === 'grouper' ? '#9c574a' : '#3485aa')
  if (id === 'shark') {
    fill(ctx, 'M30 40 L81 66 Q112 55 140 59 L165 23 Q167 51 181 57 Q241 51 276 77 Q262 88 222 96 L180 98 L135 125 L146 99 Q106 95 81 82 L36 113 L49 80 Z', fin)
    line(ctx, 'M82 81 Q156 93 222 88 L266 79 M197 72 L194 84 M205 72 L202 84 M213 72 L210 84', '#d0d3eaa2', 1.7)
  } else if (id === 'grouper') {
    fill(ctx, 'M49 49 L92 62 Q108 48 128 45 L138 29 L144 44 L156 26 L163 43 L174 31 L180 46 Q213 47 237 66 L247 79 Q234 100 211 106 Q138 127 92 91 L49 110 Q62 79 49 49 Z', fin)
    fill(ctx, 'M152 80 Q171 82 187 106 Q157 102 145 91 Z', '#b26c5b')
    line(ctx, 'M104 68 l4 5 m7 10 l5 6 m11 -34 l4 5 m2 13 l4 6 m12 20 l5 5 m20 -44 l4 5 m4 13 l4 5 m10 -15 l5 5', '#8a514b', 3.5)
    line(ctx, 'M232 85 Q238 86 245 80', '#593e43', 2)
  } else {
    fill(ctx, 'M63 48 L108 66 Q150 25 195 48 Q224 57 238 77 Q220 106 185 113 Q143 120 108 90 L63 108 L77 80 Z', fin)
    fill(ctx, 'M63 48 L106 66 L106 90 L63 108 L77 80 Z', '#efdc8d')
    line(ctx, 'M110 78 Q150 52 189 56 Q174 75 152 85 Q169 96 197 97', '#255880', 8)
    fill(ctx, 'M153 79 Q163 87 167 105 Q148 98 143 85 Z', '#67c9e5')
  }
  ctx.fillStyle = '#1b2a36'
  ctx.beginPath()
  ctx.arc(id === 'shark' ? 246 : 219, 70, 3.1, 0, Math.PI * 2)
  ctx.fill()
}

function seaTurtle(ctx: CanvasRenderingContext2D) {
  fill(ctx, 'M98 72 L75 63 Q48 35 70 30 Q108 41 130 65 L165 53 Q180 25 211 21 Q228 26 207 48 L193 73 L212 80 Q249 68 255 83 Q252 100 217 98 L196 102 Q183 128 150 141 Q137 143 140 131 L152 112 L120 113 Q86 140 70 127 Q66 120 89 109 L102 95 L77 93 Z', '#73ba8e')
  fill(ctx, 'M95 83 Q100 51 145 48 Q193 48 208 79 Q202 115 152 119 Q109 118 95 83 Z', '#a0db9a')
  fill(ctx, 'M109 82 Q114 63 149 59 Q179 61 195 82 Q185 105 150 108 Q123 104 109 82 Z', '#43877d')
  line(ctx, 'M120 68 L138 74 L138 94 L124 101 M138 74 L159 65 L180 75 L178 94 L156 104 L138 94 M180 75 L192 71 M178 94 L191 101', '#a9dca4', 2)
  fill(ctx, 'M235 80 Q240 76 244 81 Q240 85 236 84 Z', '#284c46')
}

function seaPlant(ctx: CanvasRenderingContext2D, id: 'eelgrass' | 'kelp' | 'seaflower') {
  const color = species[id].color
  ctx.save()
  ctx.translate(158, 132)
  for (const [index, angle] of [-1.04, -0.61, -0.33, 0.06, 0.43, 0.71, 1.04].entries()) {
    ctx.save()
    ctx.rotate(angle)
    const height = 72 + (1 - Math.abs(angle) / 1.1) * 46
    if (id === 'eelgrass') {
      fill(ctx, 'M0 0 Q-16 -53 5 ' + -height + ' Q3 -63 5 -37 Q3 -15 2 0 Z', color + (index % 2 ? 'd0' : 'ff'))
    } else if (id === 'kelp') {
      line(ctx, 'M0 0 Q-12 -55 0 ' + -height, '#9b955f', 1.6)
      for (let step = 1; step <= 7; step++) {
        const y = -height * step / 8
        const spread = (step % 2 ? -1 : 1) * (25 - step * 2)
        fill(ctx, 'M-4 ' + y + ' q' + spread + ' -3 ' + spread * 1.15 + ' -19 q' + -spread + ' -1 ' + -spread * 1.15 + ' 19 Z', color)
      }
    } else {
      line(ctx, 'M0 0 Q-12 -49 -4 ' + -height, color, 2)
      for (let step = 1; step <= 6; step++) {
        const y = -height * step / 7
        const bend = (step % 2 ? -1 : 1) * 12
        line(ctx, 'M-5 ' + y + ' q' + bend + ' -4 ' + bend + ' -17 m0 6 l' + bend * 0.4 + ' -8', color, 2)
      }
    }
    ctx.restore()
  }
  ctx.restore()
}

export function Portrait({ entity, lengthM }: { entity: Entity; lengthM?: number }) {
  const canvas = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const ctx = canvas.current?.getContext('2d')
    if (!ctx) return
    ctx.setTransform(2, 0, 0, 2, 0, 0)
    ctx.clearRect(0, 0, 320, 151)
    const color = isBite(entity) && entity.bite.stage === 'larva' ? bitColor : species[entity.species].color
    ctx.save()
    ctx.strokeStyle = color + '26'
    ctx.lineWidth = 0.8
    for (const radius of [47, 57, 67]) {
      ctx.beginPath()
      ctx.arc(160, 76, radius, 0, Math.PI * 2)
      ctx.stroke()
    }
    for (const x of [46, 274]) {
      line(ctx, 'M' + (x - 5) + ' 76 h10 M' + x + ' 71 v10', color + '62', 1)
    }
    line(ctx, 'M16 76 h13 M291 76 h13 M160 3 v9 M160 139 v9', color + '50', 1)
    ctx.globalAlpha = entity.died === null ? 1 : 0.53
    if (isBite(entity)) {
      if (entity.bite.stage === 'larva') {
        fill(ctx, 'M76 95 Q110 103 131 82 Q140 44 182 48 Q206 50 214 70 Q219 90 200 103 Q175 119 139 103 Q103 113 76 95Z', color)
        line(ctx, 'M133 81 Q145 83 149 105 M153 62 Q169 74 168 109 M176 52 Q189 67 189 106', '#977243', 2)
        fill(ctx, 'M200 68 a3 3 0 1 0 0.1 0Z', '#283239')
      } else {
        fill(ctx, 'M166 69 Q72 15 34 45 Q66 92 152 86 M166 81 Q78 132 44 115 Q81 78 156 73', '#f8c495b9')
        line(ctx, 'M148 78 Q91 57 52 47 M151 83 Q93 105 61 111', '#b97662', 1.7)
        fill(ctx, 'M92 78 Q145 53 191 66 Q215 58 227 69 Q234 85 214 94 Q164 105 92 84Z', color)
        line(ctx, 'M213 89 l27 7 -16 -15 M213 67 Q237 60 256 43', '#ffe1ae', 2)
        fill(ctx, 'M214 69 a4 4 0 1 0 0.1 0Z', '#293139')
      }
      ctx.restore()
      return
    }
    if (hasAnatomy(entity)) {
      const model = buildAnatomy(entity, (lengthM ?? 0.1) * 100, entity.species === 'blob' ? 0.25 : 0)
      const reference = entity.species === 'blob' ? Math.max(8, model.footprint ?? model.length, model.torsoWidth) : 12
      renderAnatomy(ctx, model, { width: 320, height: 151, reference, camera: defaultAnatomyCamera, layer: 'body' })
      ctx.restore()
      return
    }
    ctx.translate(160, 75)
    const scale = 0.80 + gene(entity, 0) * 0.23
    ctx.scale(scale, scale)
    ctx.translate(-160, -75)
    switch (entity.species) {
      case 'crawler':
      case 'swimmer': basal(ctx, entity); break
      case 'deer': deer(ctx); break
      case 'hare': hare(ctx); break
      case 'heather': heather(ctx); break
      case 'fern': fern(ctx); break
      case 'fox':
      case 'lynx': landPredator(ctx, entity.species); break
      case 'surgeon':
      case 'grouper':
      case 'shark': fish(ctx, entity.species); break
      case 'turtle': seaTurtle(ctx); break
      case 'eelgrass':
      case 'kelp':
      case 'seaflower': seaPlant(ctx, entity.species); break
    }
    ctx.restore()
  }, [entity, lengthM])

  return <canvas className="specimen-portrait" ref={canvas} width={640} height={302} aria-hidden="true" />
}
