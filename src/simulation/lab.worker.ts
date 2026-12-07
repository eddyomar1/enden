import { createLab, reduce, updateFrom } from './lab.ts'
import type { Action } from './lab.ts'

let lab = createLab()
self.postMessage(updateFrom(lab))

self.onmessage = ({ data }: MessageEvent<Action | { type: 'snapshot' }>) => {
  if (data.type === 'snapshot') {
    self.postMessage({ type: 'snapshot', lab })
    return
  }
  const previous = lab
  lab = reduce(lab, data)
  self.postMessage(updateFrom(lab, data.type === 'reset' ? undefined : previous))
}
