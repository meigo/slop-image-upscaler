import { computeFit } from './viewportMath'

export class Viewport {
  private minZoom = 0.1
  zoom = $state(1)
  panX = $state(0)
  panY = $state(0)
  // True after a manual zoom/pan; cleared by fitTo() so fits re-arm auto-refit.
  touched = $state(false)

  wheelAt(cx: number, cy: number, deltaY: number): void {
    this.zoomAt(cx, cy, Math.exp(-deltaY * 0.002))
  }

  // Multiply zoom by factor, keeping the image point under (cx, cy) fixed.
  zoomAt(cx: number, cy: number, factor: number): void {
    this.touched = true
    const next = Math.min(64, Math.max(this.minZoom, this.zoom * factor))
    this.panX = cx - (cx - this.panX) * (next / this.zoom)
    this.panY = cy - (cy - this.panY) * (next / this.zoom)
    this.zoom = next
  }

  panBy(dx: number, dy: number): void {
    this.touched = true
    this.panX += dx
    this.panY += dy
  }

  fitTo(cw: number, ch: number, iw: number, ih: number): void {
    if (cw <= 0 || ch <= 0 || iw <= 0 || ih <= 0) return
    const f = computeFit(cw, ch, iw, ih)
    this.minZoom = Math.min(0.1, f.zoom)
    this.zoom = f.zoom
    this.panX = f.panX
    this.panY = f.panY
    this.touched = false
  }
}
