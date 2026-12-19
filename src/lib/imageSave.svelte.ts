import type { RasterImage, Scale, Size } from '../types'
import { encodeImage, exportName, type ExportFormat } from './exportImage'
import { deliverFile, saveImage, errorMessage } from './saveFile'

export class ImageSave {
  busy = $state(false)
  notice = $state<string | null>(null)
  ready = $state<{ file: File; error: string } | null>(null)
  private revision = 0

  reset() {
    this.revision++
    this.notice = null
    this.ready = null
  }

  async copy(image: RasterImage) {
    if (this.busy) return
    this.notice = null
    if (!navigator.clipboard?.write || typeof ClipboardItem === 'undefined')
      return 'Clipboard access is unavailable here. Use Save image instead.'
    this.busy = true
    const revision = this.revision
    try {
      // Start the write within the click, even when PNG encoding takes longer than the gesture.
      const png = encodeImage(image, 'image/png', 1).then((blob) => {
        if (revision !== this.revision) throw new Error('Image changed')
        return blob
      })
      // Permission denial can happen before the browser consumes the promised blob.
      void png.catch(() => {})
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': png })])
      if (revision === this.revision) this.notice = 'Copied image as PNG.'
    } catch {
      if (revision === this.revision)
        return 'Could not copy. Allow clipboard access or use Save image.'
    } finally {
      this.busy = false
    }
  }

  async save(
    image: RasterImage,
    sourceName: string | undefined,
    scale: Scale | Size,
    format: ExportFormat,
    quality: number,
    share: boolean,
  ) {
    if (this.busy) return
    this.busy = true
    this.notice = null
    const revision = this.revision
    try {
      const blob = await encodeImage(image, format, quality)
      if (revision !== this.revision) return
      const name = exportName(sourceName, scale, blob.type)
      const fallback =
        blob.type === format
          ? null
          : `This browser can't encode ${format.split('/')[1].toUpperCase()}. Saved as ${blob.type.split('/')[1].toUpperCase()}.`
      if (share) {
        const file = new File([blob], name, { type: blob.type })
        const r = await deliverFile(file)
        if (revision !== this.revision) return
        if (r.kind === 'shared') this.notice = fallback ?? `Sent ${name} to the share sheet.`
        else if (r.kind === 'downloaded') this.notice = fallback ?? `Downloaded ${name}.`
        else if (r.kind === 'ready') this.ready = { file, error: r.error }
      } else if ((await saveImage(blob, name)) === 'saved' && revision === this.revision) {
        this.notice = fallback ?? 'Saved.'
      }
    } catch (err) {
      if (revision === this.revision) return `Save failed: ${errorMessage(err)}`
    } finally {
      this.busy = false
    }
  }
}
