import { afterEach, it, expect, vi } from 'vitest'
import { ImageSave } from '../src/lib/imageSave.svelte'
import { encodeImage } from '../src/lib/exportImage'
import { saveImage, deliverFile } from '../src/lib/saveFile'

vi.mock('../src/lib/exportImage', async (original) => ({
  ...(await original<typeof import('../src/lib/exportImage')>()),
  encodeImage: vi.fn(async () => new Blob([], { type: 'image/png' })),
}))
vi.mock('../src/lib/saveFile', () => ({
  saveImage: vi.fn(async () => 'saved'),
  deliverFile: vi.fn(),
}))

const image = { width: 1, height: 1, data: new Uint8ClampedArray(4) }

it('drops an obsolete encode before opening the picker', async () => {
  const saver = new ImageSave()
  const pending = saver.save(image, 'old.png', 4, 'image/png', 1, false)
  saver.reset()
  await pending
  expect(saveImage).not.toHaveBeenCalled()
  expect(saver.busy).toBe(false)
})

it('encodes only once on double click and names the actual format', async () => {
  vi.clearAllMocks()
  const saver = new ImageSave()
  const save = () => saver.save(image, 'file.jpg', 2, 'image/webp', 1, false)
  await Promise.all([save(), save()])
  expect(encodeImage).toHaveBeenCalledTimes(1)
  expect(saveImage).toHaveBeenCalledWith(expect.any(Blob), 'file@2x.png')
  expect(saver.notice).toContain('PNG')
})

it('does not reopen the share dialog after a replacement', async () => {
  const saver = new ImageSave()
  vi.mocked(deliverFile).mockImplementationOnce(async () => {
    saver.reset()
    return { kind: 'ready', error: '' }
  })
  await saver.save(image, 'old.png', 4, 'image/png', 1, true)
  expect(deliverFile).toHaveBeenCalled()
  expect(saver.ready).toBeNull()
})

afterEach(() => {
  vi.unstubAllGlobals()
})

it('writes PNG during the user gesture and reports permission denial', async () => {
  const write = vi.fn().mockRejectedValue(new Error('permission denied'))
  vi.stubGlobal('navigator', { clipboard: { write } })
  vi.stubGlobal(
    'ClipboardItem',
    class {
      constructor(readonly data: Record<string, Promise<Blob>>) {}
    },
  )
  const saver = new ImageSave()
  const pending = saver.copy(image)
  expect(write).toHaveBeenCalledOnce()
  expect(write.mock.calls[0][0][0].data['image/png']).toBeInstanceOf(Promise)
  await expect(pending).resolves.toContain('Save image')
  expect(saver.busy).toBe(false)
})
