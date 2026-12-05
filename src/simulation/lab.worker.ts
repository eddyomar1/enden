import { createLab, reduce, updateFrom } from './lab.ts'
import type { Action } from './lab.ts'

let lab = createLab()
self.postMessage(updateFrom(lab))

self.onmessage = ({ data }: MessageEvent<Action>) => {
  const previous = lab
  lab = reduce(lab, data)
  self.postMessage(updateFrom(lab, data.type === 'reset' ? undefined : previous))
}
