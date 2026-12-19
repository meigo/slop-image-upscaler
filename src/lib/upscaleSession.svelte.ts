import { ResizeClient } from './resizeClient'
import { sizeError, scaledSize } from './outputSize'
import type { Size, ResizeMethod, Ep, ModelId, RasterImage, Scale, UpscaleProgress } from '../types'
import { resizeImage } from './decode'
import { fitInput } from './limits'
import { DEFAULT_MODEL } from './models'
import { UpscalerClient, UpscaleError } from './workerClient'
import { ImageSave } from './imageSave.svelte'

function describe(p: UpscaleProgress): string {
  if (p.phase === 'download')
    return p.total
      ? `Downloading model… ${Math.round((p.loaded / p.total) * 100)}%`
      : `Downloading model… ${(p.loaded / 1e6).toFixed(1)} MB`
  if (p.phase === 'init') return 'Starting model…'
  return `Upscaling… tile ${p.done}/${p.total}`
}

export class UpscaleSession {
  readonly saver = new ImageSave()
  private runId = 0
  private readonly resizer = new ResizeClient()
  private source: RasterImage | null = null
  method = $state<'ai' | ResizeMethod>('ai')
  custom = $state.raw<Size | null>(null)
  strength = $state(100)
  blending = $state(false)

  private downscaledFor: Scale | null = null
  sourceName?: string
  original = $state.raw<RasterImage | null>(null)
  result = $state.raw<RasterImage | null>(null)
  modelId = $state<ModelId>(DEFAULT_MODEL)
  scale = $state<Scale>(4)
  ep = $state<Ep | null>(null)
  running = $state(false)
  stage = $state<string | null>(null)
  error = $state<{ text: string; retry: boolean } | null>(null)
  tooBig = $state<{ w: number; h: number } | null>(null)

  private readonly maxPixels: number
  private readonly forceWasm: boolean
  private readonly client: Pick<UpscalerClient, 'upscale' | 'cancel'>

  constructor(
    maxPixels: number,
    forceWasm: boolean,
    client: Pick<UpscalerClient, 'upscale' | 'cancel'> = new UpscalerClient(),
  ) {
    this.maxPixels = maxPixels
    this.forceWasm = forceWasm
    this.client = client
  }

  get target(): Size {
    if (this.custom) return this.custom
    return this.original ? scaledSize(this.original, this.scale * 100) : { width: 0, height: 0 }
  }

  get validation() {
    if (!this.original || (!this.custom && this.method === 'ai')) return null
    return sizeError(this.original, this.target, this.maxPixels, this.method === 'ai')
  }

  setPreset(scale: Scale | 'custom') {
    if (!this.source) return
    this.custom = scale === 'custom' ? scaledSize(this.source, this.scale * 100) : null
    if (scale !== 'custom') this.scale = scale
    this.settingsChanged()
  }

  replace(image: RasterImage, name: string) {
    if (this.running) this.cancel()
    this.custom = null
    this.source = this.original = image
    this.sourceName = name
    this.downscaledFor = null
    this.settingsChanged()
  }

  settingsChanged() {
    this.runId++
    this.resetBlend()
    this.ep = null
    this.tooBig = null
    this.error = null
    this.result = null
    this.saver.reset()
    // A downscale only fits the scale it was made for: go back to full resolution, and let the
    // size check on the next Upscale decide again.
    if (
      this.source &&
      this.downscaledFor !== null &&
      (this.scale !== this.downscaledFor || this.custom || this.method !== 'ai')
    ) {
      this.original = this.source
      this.downscaledFor = null
    }
  }

  upscale() {
    if (!this.original || this.running || this.blending || this.validation) return
    if (this.method !== 'ai' || this.custom) return this.run(this.original)
    const f = fitInput(this.original.width, this.original.height, this.scale, this.maxPixels)
    if (!f.ok) {
      this.tooBig = { w: f.w, h: f.h }
      return
    }
    return this.run(this.original)
  }

  acceptDownscale() {
    if (!this.original || !this.tooBig) return
    try {
      this.original = resizeImage(this.original, this.tooBig.w, this.tooBig.h)
    } catch {
      this.tooBig = null
      this.error = {
        text: 'Could not resize this image. Try opening a smaller version.',
        retry: false,
      }
      return
    }
    this.downscaledFor = this.scale
    this.tooBig = null
    return this.run(this.original)
  }

  private async run(img: RasterImage) {
    const id = ++this.runId
    this.running = true
    this.ep = null
    this.error = null
    this.saver.reset()
    this.stage = this.method === 'ai' ? 'Starting…' : 'Resizing…'
    try {
      const size = this.target
      const exactScale = [2, 4].find(
        (n) => img.width * n === size.width && img.height * n === size.height,
      ) as Scale | undefined
      const output =
        this.method !== 'ai'
          ? await this.resizer.process({ type: 'resize', source: img, size, method: this.method })
          : await this.client.upscale(
              img,
              this.modelId,
              exactScale ?? this.scale,
              this.forceWasm,
              (p) => (this.stage = describe(p)),
              (e) => (this.ep = e),
              exactScale ? undefined : size,
            )
      if (id === this.runId) {
        this.resetBlend()
        this.result = output
      }
    } catch (err) {
      if (id !== this.runId) return
      if (this.method !== 'ai') {
        this.resizer.close()
        this.error = { text: 'Could not resize the image. Try smaller dimensions.', retry: false }
      } else if (err instanceof UpscaleError && err.kind === 'download')
        this.error = {
          text: "Couldn't download the model files. Check your connection.",
          retry: true,
        }
      else
        this.error = {
          text: `Upscaling failed (${err instanceof Error ? err.message : String(err)}). Try a smaller image or the General model.`,
          retry: false,
        }
    } finally {
      if (id === this.runId) {
        this.running = false
        this.stage = null
      }
    }
  }

  private resetBlend() {
    this.resizer.close()
    this.blending = false
    this.strength = 100
  }

  async adjustStrength(value: number) {
    if (!this.result || !this.original || this.running || this.method !== 'ai') return
    const initial = this.strength === 100
    this.strength = value
    this.saver.reset()
    if (this.blending) return
    this.blending = true
    const id = this.runId
    let sendInputs = initial
    try {
      // Coalesce slider events while the worker is busy. Never blend an already blended image.
      while (this.blending && id === this.runId) {
        const strength = this.strength
        const output = await this.resizer.process({
          type: 'blend',
          strength,
          source: sendInputs ? this.original : undefined,
          ai: sendInputs ? this.result : undefined,
        })
        if (!this.blending || id !== this.runId) return
        sendInputs = strength === 100
        if (strength === this.strength || sendInputs) this.result = output
        if (strength === this.strength) {
          this.blending = false
          if (sendInputs) this.resizer.close()
        }
      }
    } catch {
      if (!this.blending || id !== this.runId) return
      this.resetBlend()
      if (!initial) this.result = null
      this.error = { text: 'Could not adjust AI strength. Try a smaller image.', retry: false }
    }
  }

  dispose() {
    this.cancel()
    this.resizer.close()
    this.saver.reset()
  }

  cancel() {
    this.runId++
    this.client.cancel()
    if (this.method !== 'ai' || this.blending) this.resetBlend()
    this.ep = null
    this.running = false
    this.stage = null
  }
}
