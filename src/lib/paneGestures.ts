import type { Viewport } from './viewport.svelte'
import { pinchStep, type Point } from './viewportMath'

// Each pane owns its pointers, even when both panes share a viewport.
export function paneGestures(viewport: Viewport) {
  const pointers = new Map<number, Point>()
  function wheel(e: WheelEvent) {
    e.preventDefault()
    const r = (e.currentTarget as Element).getBoundingClientRect()
    viewport.wheelAt(e.clientX - r.left, e.clientY - r.top, e.deltaY)
  }
  function down(e: PointerEvent) {
    if (e.button !== 0 || pointers.size >= 2) return
    ;(e.currentTarget as Element).setPointerCapture(e.pointerId)
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY })
  }
  function move(e: PointerEvent) {
    const prev = pointers.get(e.pointerId)
    if (!prev) return
    const cur = { x: e.clientX, y: e.clientY }
    const other = [...pointers.entries()].find(([id]) => id !== e.pointerId)?.[1]
    if (other) {
      const s = pinchStep(prev, other, cur, other)
      const r = (e.currentTarget as Element).getBoundingClientRect()
      viewport.zoomAt(s.cx - r.left, s.cy - r.top, s.factor)
      viewport.panBy(s.dx, s.dy)
    } else viewport.panBy(cur.x - prev.x, cur.y - prev.y)
    pointers.set(e.pointerId, cur)
  }
  function up(e: PointerEvent) {
    pointers.delete(e.pointerId)
  }
  return {
    onwheel: wheel,
    onpointerdown: down,
    onpointermove: move,
    onpointerup: up,
    onpointercancel: up,
    onlostpointercapture: up,
  }
}
