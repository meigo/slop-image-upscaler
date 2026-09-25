/** Saving the result. Chromium: save picker. iPhone/iPad: share sheet (Save to Files).
 *  Elsewhere, or when the share sheet can't open: a plain download. */
import { canShareFile, saveToFilesAvailable, shareFile } from './share'

declare global {
  interface Window {
    showSaveFilePicker?: (opts: {
      suggestedName: string
      types: { description: string; accept: Record<string, string[]> }[]
    }) => Promise<FileSystemFileHandle>
  }
}

// iPad can cancel a download whose object URL is revoked too soon.
const REVOKE_DELAY_MS = 60_000

export function downloadBlob(blob: Blob, name: string): void {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), REVOKE_DELAY_MS)
}

export async function saveImage(blob: Blob, name: string): Promise<'saved' | 'cancelled'> {
  if (window.showSaveFilePicker) {
    const ext = '.' + name.split('.').pop()
    try {
      const h = await window.showSaveFilePicker({
        suggestedName: name,
        types: [{ description: 'Image', accept: { [blob.type]: [ext] } }],
      })
      const w = await h.createWritable()
      await w.write(blob)
      await w.close()
      return 'saved'
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return 'cancelled'
      throw err
    }
  }
  const file = new File([blob], name, { type: blob.type })
  if (saveToFilesAvailable() && canShareFile(file)) {
    const r = await shareFile(file)
    if (r.outcome === 'shared') return 'saved'
    if (r.outcome === 'dismissed') return 'cancelled'
    // 'needs-tap' (encoding outlasted the tap) or 'failed': fall through to a download.
  }
  downloadBlob(blob, name)
  return 'saved'
}
