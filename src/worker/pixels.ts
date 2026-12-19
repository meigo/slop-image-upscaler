import type { RasterImage } from '../types'

/** RGBA bytes → planar float RGB in [0,1] ([R…, G…, B…]), the models' NCHW input. */
export function toPlanarRgb(img: RasterImage): Float32Array {
  const n = img.width * img.height
  const f = new Float32Array(3 * n)
  for (let i = 0; i < n; i++) {
    f[i] = img.data[i * 4] / 255
    f[n + i] = img.data[i * 4 + 1] / 255
    f[2 * n + i] = img.data[i * 4 + 2] / 255
  }
  return f
}

/** Convert the core of a padded model output directly into its final RGBA rectangle.
 * Uint8ClampedArray clips model values outside [0,1] after rounding. */
export function writePlanarRgb(
  f: Float32Array,
  out: RasterImage,
  x: number,
  y: number,
  width: number,
  height: number,
  pad: number,
): void {
  const stride = width + pad * 2
  const n = stride * (height + pad * 2)
  if (f.length !== 3 * n) throw new Error('Unexpected model output size')
  for (let row = 0; row < height; row++) {
    let i = (row + pad) * stride + pad
    let d = ((row + y) * out.width + x) * 4
    for (let col = 0; col < width; col++, i++, d += 4) {
      out.data[d] = Math.round(f[i] * 255)
      out.data[d + 1] = Math.round(f[n + i] * 255)
      out.data[d + 2] = Math.round(f[2 * n + i] * 255)
      out.data[d + 3] = 255
    }
  }
}

export function fromPlanarRgb(f: Float32Array, width: number, height: number): RasterImage {
  const image = { width, height, data: new Uint8ClampedArray(width * height * 4) }
  writePlanarRgb(f, image, 0, 0, width, height, 0)
  return image
}

export function hasAlpha(img: RasterImage): boolean {
  for (let i = 3; i < img.data.length; i += 4) if (img.data[i] !== 255) return true
  return false
}

/** Resize alpha directly between RGBA buffers, with pixel-centre alignment and clamped edges.
 * Reading and writing in place in the respective images avoids two full channel buffers. */
export function resizeAlpha(src: RasterImage, out: RasterImage): void {
  const { width: w, height: h, data } = src
  const { width: tw, height: th } = out
  for (let y = 0; y < th; y++) {
    const sy = Math.min(h - 1, Math.max(0, ((y + 0.5) * h) / th - 0.5))
    const y0 = Math.floor(sy)
    const y1 = Math.min(h - 1, y0 + 1)
    const fy = sy - y0
    for (let x = 0; x < tw; x++) {
      const sx = Math.min(w - 1, Math.max(0, ((x + 0.5) * w) / tw - 0.5))
      const x0 = Math.floor(sx)
      const x1 = Math.min(w - 1, x0 + 1)
      const fx = sx - x0
      const a = (y0 * w + x0) * 4 + 3
      const b = (y1 * w + x0) * 4 + 3
      const dx = (x1 - x0) * 4
      const top = data[a] * (1 - fx) + data[a + dx] * fx
      const bot = data[b] * (1 - fx) + data[b + dx] * fx
      out.data[(y * tw + x) * 4 + 3] = Math.round(top * (1 - fy) + bot * fy)
    }
  }
}

/** Fill fully transparent pixels in a copy of the input with the colour of the nearest visible pixel
 *  (4-neighbour BFS). Canvases store premultiplied colour, so transparent pixels arrive as black;
 *  the RGB-only model would smear that black into anti-aliased edges as a dark fringe. */
export function bleedTransparent(img: RasterImage): RasterImage {
  const { width: w, height: h } = img
  // Partially transparent images may have no holes. Avoid a copy and the BFS in that case.
  let first = 3
  while (first < img.data.length && img.data[first] !== 0) first += 4
  if (first >= img.data.length) return img
  const data = img.data.slice()
  const done = new Uint8Array(w * h)
  const queue = new Int32Array(w * h)
  let tail = 0
  for (let i = 0; i < w * h; i++)
    if (data[i * 4 + 3] > 0) {
      done[i] = 1
      queue[tail++] = i
    }
  for (let head = 0; head < tail; head++) {
    const i = queue[head]
    const x = i % w
    const y = (i - x) / w
    for (const j of [
      x > 0 ? i - 1 : -1,
      x < w - 1 ? i + 1 : -1,
      y > 0 ? i - w : -1,
      y < h - 1 ? i + w : -1,
    ]) {
      if (j < 0 || done[j]) continue
      done[j] = 1
      data[j * 4] = data[i * 4]
      data[j * 4 + 1] = data[i * 4 + 1]
      data[j * 4 + 2] = data[i * 4 + 2]
      queue[tail++] = j
    }
  }
  return { width: w, height: h, data }
}
