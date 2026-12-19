import { resizeModelTile } from './resample'
import type { RasterImage, Size } from '../types'
import { planTiles, extractTile, pasteTile } from './tiling'
import {
  toPlanarRgb,
  fromPlanarRgb,
  writePlanarRgb,
  hasAlpha,
  resizeAlpha,
  bleedTransparent,
} from './pixels'

export interface UpscaleOptions {
  tile: number // core tile size in input px
  pad: number // context px per side, cropped after inference
  modelScale: number // the model's native factor (4)
  outScale: number
  size?: Size
  onTile?: (done: number, total: number) => void
}

export interface UpscaleDeps {
  /** Planar RGB [1,3,h,w] in [0,1] → planar RGB [1,3,h*modelScale,w*modelScale]. */
  run(input: Float32Array, w: number, h: number): Promise<Float32Array>
  /** High-quality RGBA resize (pica Lanczos in the worker). */
  resize(img: RasterImage, tw: number, th: number): Promise<RasterImage>
}

export async function upscaleImage(
  img: RasterImage,
  opts: UpscaleOptions,
  deps: UpscaleDeps,
): Promise<RasterImage> {
  const { tile, pad, modelScale, outScale } = opts
  const width = opts.size?.width ?? img.width * outScale
  const height = opts.size?.height ?? img.height * outScale
  const out: RasterImage = {
    width,
    height,
    data: new Uint8ClampedArray(width * height * 4),
  }
  const alpha = hasAlpha(img)
  const src = alpha ? bleedTransparent(img) : img
  const rects = planTiles(img.width, img.height, tile)
  for (const [i, r] of rects.entries()) {
    const t = extractTile(src, r, pad)
    const y = await deps.run(toPlanarRgb(t), t.width, t.height)
    if (opts.size) {
      const up = fromPlanarRgb(y, t.width * modelScale, t.height * modelScale)
      resizeModelTile(up, out, img, r, pad, modelScale)
    } else if (outScale === modelScale) {
      writePlanarRgb(
        y,
        out,
        r.x * outScale,
        r.y * outScale,
        r.w * outScale,
        r.h * outScale,
        pad * outScale,
      )
    } else {
      // Resize the whole padded tile before cropping to keep the kernel off the seam.
      const up = fromPlanarRgb(y, t.width * modelScale, t.height * modelScale)
      const resized = await deps.resize(up, t.width * outScale, t.height * outScale)
      pasteTile(out, resized, r, pad, outScale)
    }
    opts.onTile?.(i + 1, rects.length)
  }
  if (alpha) resizeAlpha(img, out)
  return out
}
