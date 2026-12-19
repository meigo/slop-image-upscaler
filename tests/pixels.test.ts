import { describe, it, expect } from 'vitest'
import {
  toPlanarRgb,
  fromPlanarRgb,
  hasAlpha,
  resizeAlpha,
  bleedTransparent,
} from '../src/worker/pixels'

describe('planar RGB', () => {
  it('round-trips RGB exactly and sets alpha to 255', () => {
    const img = {
      width: 2,
      height: 1,
      data: new Uint8ClampedArray([10, 20, 30, 7, 250, 0, 128, 99]),
    }
    const f = toPlanarRgb(img)
    expect(f.length).toBe(6)
    expect(f[0]).toBeCloseTo(10 / 255) // R plane first
    expect(f[2]).toBeCloseTo(20 / 255) // then G plane
    const back = fromPlanarRgb(f, 2, 1)
    expect([...back.data]).toEqual([10, 20, 30, 255, 250, 0, 128, 255])
  })
})

describe('alpha helpers', () => {
  it('detects any non-opaque pixel', () => {
    expect(hasAlpha({ width: 1, height: 1, data: new Uint8ClampedArray([0, 0, 0, 255]) })).toBe(
      false,
    )
    expect(hasAlpha({ width: 1, height: 1, data: new Uint8ClampedArray([0, 0, 0, 254]) })).toBe(
      true,
    )
  })
  it('interpolates alpha in both axes without touching RGB', () => {
    const src = {
      width: 2,
      height: 2,
      data: new Uint8ClampedArray([0, 0, 0, 0, 0, 0, 0, 64, 0, 0, 0, 128, 0, 0, 0, 255]),
    }
    const out = { width: 3, height: 3, data: new Uint8ClampedArray(36).fill(17) }
    resizeAlpha(src, out)
    expect([...out.data.filter((_, i) => i % 4 === 3)]).toEqual([
      0, 32, 64, 64, 112, 160, 128, 192, 255,
    ])
    expect(out.data.every((v, i) => i % 4 === 3 || v === 17)).toBe(true)
  })
  it('clamps both edges on a one-row image', () => {
    const src = { width: 2, height: 1, data: new Uint8ClampedArray([0, 0, 0, 0, 0, 0, 0, 255]) }
    const out = { width: 8, height: 1, data: new Uint8ClampedArray(32) }
    resizeAlpha(src, out)
    expect([...out.data.filter((_, i) => i % 4 === 3)]).toEqual([0, 0, 32, 96, 159, 223, 255, 255])
  })
})

describe('bleedTransparent', () => {
  it('fills fully transparent pixels with the nearest visible colour, alpha untouched', () => {
    // row: red(opaque) | transparent black | transparent black | blue(alpha 128)
    const img = {
      width: 4,
      height: 1,
      data: new Uint8ClampedArray([255, 0, 0, 255, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 255, 128]),
    }
    const out = bleedTransparent(img)
    expect([...out.data]).toEqual([255, 0, 0, 255, 255, 0, 0, 0, 0, 0, 255, 0, 0, 0, 255, 128])
    expect([...img.data.subarray(4, 8)]).toEqual([0, 0, 0, 0]) // input not mutated
  })
  it('leaves a fully transparent image as is', () => {
    const img = { width: 2, height: 1, data: new Uint8ClampedArray(8) }
    expect([...bleedTransparent(img).data]).toEqual([0, 0, 0, 0, 0, 0, 0, 0])
  })
})

it('skips the transparency flood fill when all pixels are partially visible', () => {
  const img = { width: 1, height: 1, data: new Uint8ClampedArray([10, 20, 30, 1]) }
  expect(bleedTransparent(img)).toBe(img)
})

it('clamps model overshoot during RGBA conversion', () => {
  expect([...fromPlanarRgb(new Float32Array([-0.5, 0.5, 1.2]), 1, 1).data]).toEqual([
    0, 128, 255, 255,
  ])
})
