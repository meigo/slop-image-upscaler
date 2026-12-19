import type { RasterImage, ResizeRequest } from '../types'

/** One outstanding operation. A strength adjustment reuses the previous worker's inputs. */
export class ResizeClient {
  private worker?: Worker
  private reject?: (err: Error) => void

  process(request: ResizeRequest): Promise<RasterImage> {
    return new Promise((resolve, reject) => {
      const worker = (this.worker ??= new Worker(
        new URL('../worker/resize.worker.ts', import.meta.url),
        { type: 'module' },
      ))
      this.reject = reject
      worker.onmessage = ({ data }: MessageEvent<RasterImage>) => {
        this.reject = undefined
        resolve(data)
      }
      worker.onerror = worker.onmessageerror = () =>
        reject(new Error('Could not resize the image. Try smaller dimensions.'))
      worker.postMessage(request)
    })
  }

  close() {
    this.worker?.terminate()
    this.worker = undefined
    this.reject?.(new Error('cancelled'))
    this.reject = undefined
  }
}
