import { describe, it, expect } from 'vitest'
import { createImageLoader, resampleSteps } from '../src/lib/decode'

describe('resampleSteps', () => {
  it('is one step for ≤2× reductions', () => {
    expect(resampleSteps(100, 100, 60, 60)).toEqual([{ w: 60, h: 60 }])
  })
  it('halves until within 2×, ending exactly on target', () => {
    expect(resampleSteps(1000, 800, 100, 80)).toEqual([
      { w: 500, h: 400 },
      { w: 250, h: 200 },
      { w: 125, h: 100 },
      { w: 100, h: 80 },
    ])
  })
})

it('ignores late successes and failures when another image was selected', async () => {
  const img = { width: 1, height: 1, data: new Uint8ClampedArray(4) }
  let finish!: (image: typeof img) => void
  const pending = new Promise<typeof img>((resolve) => {
    finish = resolve
  })
  const load = createImageLoader((file) => (file.size ? Promise.resolve(img) : pending))
  const old = load(new File([], 'old'))
  const newest = new File(['image'], 'new')
  await expect(load(newest)).resolves.toBe(img)
  finish(img)
  await expect(old).resolves.toBeNull()
  const fail = createImageLoader((file) =>
    file.size ? Promise.resolve(img) : Promise.reject(new Error('bad')),
  )
  const stale = fail(new File([], 'bad'))
  await fail(newest)
  await expect(stale).resolves.toBeNull()
  await expect(fail(new File([], 'bad'))).rejects.toThrow('bad')
})
