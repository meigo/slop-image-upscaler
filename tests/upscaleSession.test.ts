import { ResizeClient } from '../src/lib/resizeClient'
import { expect, it, vi } from 'vitest'
import type { RasterImage } from '../src/types'
import { UpscaleSession } from '../src/lib/upscaleSession.svelte'
import { UpscaleError, type UpscalerClient } from '../src/lib/workerClient'

const img = (width: number): RasterImage => ({
  width,
  height: width,
  data: new Uint8ClampedArray(width * width * 4),
})

vi.mock('../src/lib/decode', () => ({
  resizeImage: (_image: RasterImage, width: number) => img(width),
}))

function setup() {
  const client = { upscale: vi.fn<UpscalerClient['upscale']>(), cancel: vi.fn() }
  const session = new UpscaleSession(256, false, client)
  session.replace(img(4), 'first.png')
  return { session, client }
}

it('keeps the original source for a change of scale after downscaling', async () => {
  const { session, client } = setup()
  const source = img(8)
  session.replace(source, 'big.png')
  session.upscale()
  expect(session.tooBig).toEqual({ w: 4, h: 4 })
  expect(client.upscale).not.toHaveBeenCalled()
  client.upscale.mockResolvedValue(img(16))
  await session.acceptDownscale()
  expect(session.original?.width).toBe(4)
  expect(session.result?.width).toBe(16)
  session.scale = 2
  session.settingsChanged()
  expect(session.original).toBe(source)
  expect(session.result).toBeNull()
  await session.upscale()
  expect(client.upscale.mock.lastCall?.[0]).toBe(source)
})

it('ignores a completed job when a replacement and restart happen before its continuation', async () => {
  const { session, client } = setup()
  let finish!: (v: RasterImage) => void
  client.upscale.mockResolvedValueOnce(img(16)).mockImplementationOnce(
    () =>
      new Promise((resolve) => {
        finish = resolve
      }),
  )
  const pending = session.upscale()
  session.replace(img(2), 'next.png')
  const current = session.upscale()
  await pending
  expect(client.cancel).toHaveBeenCalledOnce()
  expect(session.running).toBe(true)
  expect(session.result).toBeNull()
  expect(session.stage).toBe('Starting…')
  finish(img(8))
  await current
  expect(session.result?.width).toBe(8)
  expect(session.running).toBe(false)
})

it('allows retry after a failed download and prevents overlapping runs', async () => {
  const { session, client } = setup()
  client.upscale
    .mockRejectedValueOnce(new UpscaleError('download', 'offline'))
    .mockResolvedValueOnce(img(16))
  const pending = session.upscale()
  session.upscale()
  await pending
  expect(client.upscale).toHaveBeenCalledOnce()
  expect(session.error?.retry).toBe(true)
  await session.upscale()
  expect(session.error).toBeNull()
  expect(session.result?.width).toBe(16)
})

it('routes custom AI sizes and validates before starting a worker', async () => {
  const { session, client } = setup()
  session.setPreset('custom')
  session.custom = { width: 500, height: 500 }
  await session.upscale()
  expect(client.upscale).not.toHaveBeenCalled()
  session.custom = { width: 6, height: 6 }
  client.upscale.mockResolvedValue(img(6))
  await session.upscale()
  expect(client.upscale.mock.lastCall?.at(-1)).toEqual({ width: 6, height: 6 })
  expect(session.result?.width).toBe(6)
  session.setPreset(2)
  expect(session.target).toEqual({ width: 8, height: 8 })
  expect(session.result).toBeNull()
})

it('coalesces slider moves without sending a blended result back to the model', async () => {
  const { session, client } = setup()
  client.upscale.mockResolvedValue(img(16))
  await session.upscale()
  const ai = session.result
  const process = vi.spyOn(ResizeClient.prototype, 'process').mockResolvedValue(img(16))
  try {
    const first = session.adjustStrength(40)
    void session.adjustStrength(30)
    void session.adjustStrength(25)
    await first
    expect(process).toHaveBeenCalledTimes(2)
    expect(process.mock.calls[0][0]).toMatchObject({ ai, strength: 40 })
    expect(process.mock.calls[1][0]).toEqual({
      type: 'blend',
      strength: 25,
      ai: undefined,
      source: undefined,
    })
    expect(session.blending).toBe(false)
    expect(client.upscale).toHaveBeenCalledOnce()
  } finally {
    process.mockRestore()
  }
})
