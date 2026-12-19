import type { RasterImage, Size } from '../types'

export type ExportFormat = 'image/png' | 'image/jpeg' | 'image/webp'

const EXT: Record<string, string> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/webp': 'webp',
}

/** Pass the encoded blob's type, not the requested one: Safari returns PNG for a WebP request. */
export function exportName(
  sourceName: string | undefined,
  scale: number | Size,
  mime: string,
): string {
  const base = (sourceName ?? '').replace(/\.[^./\\]*$/, '').trim() || 'upscaled'
  const suffix = typeof scale === 'number' ? `${scale}x` : `${scale.width}x${scale.height}`
  return `${base}@${suffix}.${EXT[mime] ?? 'png'}`
}

export async function encodeImage(
  img: RasterImage,
  format: ExportFormat,
  quality: number,
): Promise<Blob> {
  const pixels = new OffscreenCanvas(img.width, img.height)
  try {
    const ctx = pixels.getContext('2d')!
    ctx.putImageData(new ImageData(img.data, img.width, img.height), 0, 0)
    // Paint behind transparent pixels without allocating another full-size canvas.
    if (format === 'image/jpeg') {
      ctx.globalCompositeOperation = 'destination-over'
      ctx.fillStyle = '#ffffff'
      ctx.fillRect(0, 0, img.width, img.height)
    }
    return await pixels.convertToBlob({ type: format, quality })
  } finally {
    pixels.width = 0
  }
}
