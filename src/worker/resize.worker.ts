import type { RasterImage, ResizeRequest } from '../types'
import { blendStrength, resizeRaster } from './resample'

// Retain the unmodified model output only while adjusting strength.
let source: RasterImage | undefined
let ai: RasterImage | undefined

self.onmessage = ({ data }: MessageEvent<ResizeRequest>) => {
  let out: RasterImage
  if (data.type === 'resize') {
    out = resizeRaster(data.source, data.size, data.method)
  } else {
    source = data.source ?? source
    ai = data.ai ?? ai
    if (!source || !ai) throw new Error('Missing source or AI output')
    if (data.strength === 100) {
      out = ai
      ai = source = undefined
    } else {
      out = resizeRaster(source, ai, 'bicubic')
      if (data.strength) blendStrength(out, ai, data.strength)
    }
  }
  ;(self as unknown as Worker).postMessage(out, [out.data.buffer])
}
