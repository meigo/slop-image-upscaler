import type { Size } from '../types'
import { MAX_OUTPUT_SIDE } from './limits'

export function scaledSize(input: Size, percent: number): Size {
  return {
    width: Math.max(1, Math.round((input.width * percent) / 100)),
    height: Math.max(1, Math.round((input.height * percent) / 100)),
  }
}

export function sizeError(input: Size, size: Size, maxPixels: number, ai: boolean) {
  const { width, height } = size
  if (![width, height].every((n) => Number.isInteger(n) && n > 0))
    return 'Enter positive whole pixel dimensions.'
  if (Math.max(width, height) > MAX_OUTPUT_SIDE)
    return `Each side must be at most ${MAX_OUTPUT_SIDE} px.`
  if (width * height > maxPixels) return 'This device supports up to 16.7 megapixels.'
  if (ai && (width < input.width || height < input.height))
    return 'For smaller sizes, choose a non-AI method.'
  return null
}
