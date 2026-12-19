import type { RasterImage, ResizeMethod, Size } from '../types'
import type { Rect } from './tiling'

function kernel(x: number, cubic: boolean) {
  x = Math.abs(x)
  if (cubic) {
    // Catmull-Rom
    if (x < 1) return 1 + x * x * (1.5 * x - 2.5)
    return x < 2 ? -0.5 * (x - 1) * (x - 2) ** 2 : 0
  }
  if (!x) return 1
  const p = Math.PI * x
  return x < 3 ? (3 * Math.sin(p) * Math.sin(p / 3)) / (p * p) : 0
}

// Coordinates are global so adjacent AI tiles sample at the same phase.
function taps(
  start: number,
  count: number,
  ratio: number,
  offset: number,
  length: number,
  cubic: boolean,
) {
  const stretch = Math.max(1, ratio)
  const radius = (cubic ? 2 : 3) * stretch
  return Array.from({ length: count }, (_, i) => {
    const center = (i + start + 0.5) * ratio - 0.5 - offset
    const first = Math.max(0, Math.ceil(center - radius))
    const last = Math.min(length - 1, Math.floor(center + radius))
    const weights = new Float64Array(last - first + 1)
    let total = 0
    for (let j = 0; j < weights.length; j++) {
      weights[j] = kernel((first + j - center) / stretch, cubic)
      total += weights[j]
    }
    for (let j = 0; j < weights.length; j++) weights[j] /= total
    return { first, weights }
  })
}

/** Separable filtering in premultiplied RGBA. Keep only the rows needed by the next output line. */
function filter(
  src: RasterImage,
  out: RasterImage,
  area: Rect,
  full: Size,
  ox: number,
  oy: number,
  cubic: boolean,
) {
  const xs = taps(area.x, area.w, full.width / out.width, ox, src.width, cubic)
  const ys = taps(area.y, area.h, full.height / out.height, oy, src.height, cubic)
  const rows = new Map<number, Float32Array>()
  const line = new Float32Array(area.w * 4)
  for (const [y, { first, weights }] of ys.entries()) {
    line.fill(0)
    for (let j = 0; j < weights.length; j++) {
      const row = first + j
      let buf = rows.get(row)
      if (!buf) {
        buf = new Float32Array(line.length)
        for (let x = 0; x < area.w; x++) {
          const t = xs[x]
          let s = (row * src.width + t.first) * 4
          const d = x * 4
          for (let k = 0; k < t.weights.length; k++, s += 4) {
            const a = src.data[s + 3] * t.weights[k]
            buf[d] += src.data[s] * a
            buf[d + 1] += src.data[s + 1] * a
            buf[d + 2] += src.data[s + 2] * a
            buf[d + 3] += a
          }
        }
      }
      for (let i = 0; i < line.length; i++) line[i] += buf[i] * weights[j]
      // Bound the row cache even for extreme reductions with a wide filter footprint.
      if ((rows.size < 32 || rows.has(row)) && row >= (ys[y + 1]?.first ?? src.height))
        rows.set(row, buf)
      else rows.delete(row)
    }
    let d = ((area.y + y) * out.width + area.x) * 4
    for (let i = 0; i < line.length; i += 4, d += 4) {
      const a = line[i + 3]
      if (a < 0.5) continue
      out.data[d] = line[i] / a
      out.data[d + 1] = line[i + 1] / a
      out.data[d + 2] = line[i + 2] / a
      out.data[d + 3] = a
    }
  }
}

export function resizeRaster(src: RasterImage, size: Size, method: ResizeMethod): RasterImage {
  const { width, height } = size
  const data = new Uint8ClampedArray(width * height * 4)
  const out = { width, height, data }
  if (method === 'nearest') {
    for (let y = 0; y < height; y++) {
      const row = Math.floor(((y + 0.5) * src.height) / height) * src.width
      for (let x = 0; x < width; x++) {
        const s = (row + Math.floor(((x + 0.5) * src.width) / width)) * 4
        const d = (y * width + x) * 4
        for (let c = 0; c < 4; c++) data[d + c] = src.data[s + c]
      }
    }
  } else filter(src, out, { x: 0, y: 0, w: width, h: height }, src, 0, 0, method === 'bicubic')
  return out
}

export function resizeModelTile(
  tile: RasterImage,
  out: RasterImage,
  input: Size,
  r: Rect,
  pad: number,
  factor: number,
) {
  const edgeX = (v: number) => Math.round((v * out.width) / input.width)
  const edgeY = (v: number) => Math.round((v * out.height) / input.height)
  const x = edgeX(r.x),
    y = edgeY(r.y)
  const area = { x, y, w: edgeX(r.x + r.w) - x, h: edgeY(r.y + r.h) - y }
  filter(
    tile,
    out,
    area,
    { width: input.width * factor, height: input.height * factor },
    (r.x - pad) * factor,
    (r.y - pad) * factor,
    false,
  )
}

/** Interpolate premultiplied colours so transparent edges stay free of dark halos. */
export function blendStrength(base: RasterImage, ai: RasterImage, percent: number) {
  const dst = base.data,
    src = ai.data
  for (let i = 0; i < dst.length; i += 4) {
    const a = dst[i + 3] * (100 - percent),
      b = src[i + 3] * percent
    const sum = a + b
    if (!sum) continue
    for (let j = i; j < i + 3; j++) dst[j] = Math.round((dst[j] * a + src[j] * b) / sum)
    dst[i + 3] = Math.round(sum / 100)
  }
  return base
}
