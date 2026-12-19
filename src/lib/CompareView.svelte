<!-- src/lib/CompareView.svelte -->
<script lang="ts">
  import type { RasterImage } from '../types'
  import type { Viewport } from './viewport.svelte'
  import { paintRaster } from './paintRaster'
  import { paneGestures } from './paneGestures'

  let {
    original,
    result,
    viewport,
    width,
    height,
  }: {
    original: RasterImage
    result: RasterImage | null // null: not upscaled yet, right half shows a placeholder
    viewport: Viewport
    width: number // view space = output pixels
    height: number
  } = $props()

  let divider = $state(50) // percent
  let container: HTMLDivElement
  const gestures = $derived(paneGestures(viewport))
  let dividerPointer: number | null = null
  function releaseDivider(e: PointerEvent) {
    if (dividerPointer === e.pointerId) dividerPointer = null
  }
</script>

<div
  class="compare"
  bind:this={container}
  {...gestures}
  role="img"
  aria-label="Compare original and result"
>
  <!-- clip-path lives on an UNtransformed wrapper so it stays in screen space
       (aligned with the divider line); the transform is on the inner layer. -->
  <div class="clip" style:clip-path={`inset(0 ${100 - divider}% 0 0)`}>
    <div
      class="layer"
      style:transform={`translate(${viewport.panX}px, ${viewport.panY}px) scale(${viewport.zoom})`}
      style:--zoom={viewport.zoom}
    >
      <canvas
        use:paintRaster={original}
        style:width={`${width}px`}
        style:height={`${height}px`}
        style:image-rendering="pixelated"
      ></canvas>
    </div>
  </div>
  <div class="clip" style:clip-path={`inset(0 0 0 ${divider}%)`}>
    <div
      class="layer"
      style:transform={`translate(${viewport.panX}px, ${viewport.panY}px) scale(${viewport.zoom})`}
      style:--zoom={viewport.zoom}
    >
      {#if result}
        <canvas use:paintRaster={result} style:width={`${width}px`} style:height={`${height}px`}
        ></canvas>
      {:else}
        <div class="placeholder" style:width={`${width}px`} style:height={`${height}px`}>
          <span>No result yet</span>
        </div>
      {/if}
    </div>
  </div>
  <span class="tag left">Original</span>
  <span class="tag right">Result</span>
  <div
    class="divider"
    style:left={`${divider}%`}
    onpointerdown={(e) => {
      e.stopPropagation()
      if (dividerPointer !== null || e.button !== 0) return
      dividerPointer = e.pointerId
      ;(e.target as Element).setPointerCapture(e.pointerId)
    }}
    onpointermove={(e) => {
      if (e.pointerId !== dividerPointer) return
      const r = container.getBoundingClientRect()
      divider = Math.min(98, Math.max(2, ((e.clientX - r.left) / r.width) * 100))
    }}
    onpointerup={releaseDivider}
    onpointercancel={releaseDivider}
    onlostpointercapture={releaseDivider}
    onkeydown={(e) => {
      if (e.key === 'ArrowLeft') divider = Math.max(2, divider - 2)
      else if (e.key === 'ArrowRight') divider = Math.min(98, divider + 2)
      else return
      e.preventDefault()
    }}
    role="slider"
    aria-label="Comparison divider"
    aria-orientation="vertical"
    aria-valuenow={Math.round(divider)}
    aria-valuemin={2}
    aria-valuemax={98}
    tabindex="0"
  ></div>
</div>

<style>
  .compare {
    position: relative;
    overflow: hidden;
    height: 100%;
    background: var(--color-ground);
    touch-action: none;
    cursor: grab;
  }
  .clip {
    position: absolute;
    inset: 0;
  }
  .layer {
    position: absolute;
    inset: 0;
    transform-origin: 0 0;
  }
  /* Checker on the artwork itself; 16 screen px at any zoom. */
  .layer canvas {
    display: block;
    --check: calc(16px / var(--zoom, 1));
    background: repeating-conic-gradient(var(--color-check-b) 0% 25%, var(--color-check-a) 0% 50%) 0
      0 / var(--check) var(--check);
  }
  .placeholder {
    display: flex;
    align-items: center;
    justify-content: center;
    border: calc(2px / var(--zoom, 1)) dashed var(--color-line);
    box-sizing: border-box;
  }
  .placeholder span {
    color: var(--color-muted);
    font-size: calc(12px / var(--zoom, 1));
  }
  .tag {
    position: absolute;
    top: 8px;
    font-size: 11px;
    color: var(--color-muted);
    background: var(--color-panel);
    border: 1px solid var(--color-line);
    border-radius: 999px;
    padding: 2px 8px;
    pointer-events: none;
  }
  .tag.left {
    left: 8px;
  }
  .tag.right {
    right: 8px;
  }
  .divider {
    position: absolute;
    top: 0;
    bottom: 0;
    width: 8px;
    margin-left: -4px;
    cursor: col-resize;
    background: transparent;
  }
  .divider::after {
    content: '';
    position: absolute;
    inset: 0 3px;
    background: var(--color-accent);
  }
</style>
