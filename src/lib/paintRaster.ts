import type { RasterImage } from '../types'

/** Release the backing store on image or layout changes, even before browser GC. */
export function paintRaster(canvas: HTMLCanvasElement, image: RasterImage) {
  function draw(img: RasterImage) {
    canvas.width = img.width
    canvas.height = img.height
    canvas.getContext('2d')!.putImageData(new ImageData(img.data, img.width, img.height), 0, 0)
  }
  draw(image)
  return {
    update: draw,
    destroy() {
      canvas.width = 0
    },
  }
}
