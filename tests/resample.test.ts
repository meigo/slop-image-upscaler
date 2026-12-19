import { expect, it } from 'vitest'
import { blendStrength, resizeRaster } from '../src/worker/resample'
import { scaledSize, sizeError } from '../src/lib/outputSize'
import { exportName } from '../src/lib/exportImage'
import { MAX_PIXELS_APPLE_TOUCH } from '../src/lib/limits'

function row(...data: number[]) {
  return { width: data.length / 4, height: 1, data: new Uint8ClampedArray(data) }
}

it('nearest neighbour repeats exact RGBA values', () => {
  const src = row(1, 2, 3, 4, 50, 60, 70, 80)
  const out = resizeRaster(src, { width: 4, height: 2 }, 'nearest')
  const expected = [1, 2, 3, 4, 1, 2, 3, 4, 50, 60, 70, 80, 50, 60, 70, 80]
  expect([...out.data]).toEqual([...expected, ...expected])
})

for (const method of ['lanczos', 'bicubic'] as const) {
  it(method + ' filters premultiplied colours and dimensions smaller than its kernel', () => {
    const src = row(255, 0, 0, 255, 0, 0, 255, 0)
    const out = resizeRaster(src, { width: 1, height: 1 }, method)
    expect([...out.data]).toEqual([255, 0, 0, 128])
    const up = resizeRaster(src, { width: 9, height: 5 }, method)
    expect([...up.data.slice(16, 20)]).toEqual([255, 0, 0, 128])
  })
  it(method + ' preserves constant colour across borders', () => {
    const out = resizeRaster(row(111, 52, 32, 201), { width: 7, height: 11 }, method)
    for (let i = 0; i < out.data.length; i += 4)
      expect([...out.data.slice(i, i + 4)]).toEqual([111, 52, 32, 201])
  })
}

it('blends alpha and colour without leaking transparent RGB or modifying the AI image', () => {
  const base = row(255, 0, 0, 255, 0, 20, 40, 255)
  const ai = row(0, 0, 255, 0, 20, 40, 60, 255)
  expect([...blendStrength(base, ai, 50).data]).toEqual([255, 0, 0, 128, 10, 30, 50, 255])
  expect([...ai.data]).toEqual([0, 0, 255, 0, 20, 40, 60, 255])
})

it('rounds fractional sizes and names the exact output', () => {
  const size = scaledSize({ width: 319, height: 241 }, 150)
  expect(size).toEqual({ width: 479, height: 362 })
  expect(exportName('demo.png', size, 'image/jpeg')).toBe('demo@479x362.jpg')
  expect(scaledSize({ width: 1, height: 1 }, 10)).toEqual({ width: 1, height: 1 })
})

it('enforces image limits before processing custom dimensions', () => {
  const check = (width: number, height: number, ai = false) =>
    sizeError({ width: 24, height: 30 }, { width, height }, MAX_PIXELS_APPLE_TOUCH, ai)
  for (const n of [0, -5, 20.2, NaN, Infinity, 8193]) expect(check(n, 20)).toBeTruthy()
  expect(check(4096, 4097)).toBeTruthy()
  expect(check(4096, 4096)).toBeNull()
  expect(check(12, 15, true)).toBeTruthy()
  expect(check(12, 15)).toBeNull()
})
