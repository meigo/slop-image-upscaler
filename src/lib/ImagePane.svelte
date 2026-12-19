<!-- src/lib/ImagePane.svelte -->
<script lang="ts">
  import type { RasterImage } from '../types'
  import type { Viewport } from './viewport.svelte'
  import { paintRaster } from './paintRaster'
  import { paneGestures } from './paneGestures'

  let {
    image,
    label,
    viewport,
    width,
    height,
    pixelated = false,
  }: {
    image: RasterImage | null
    label: string
    viewport: Viewport
    width: number // view space = output pixels
    height: number
    pixelated?: boolean
  } = $props()

  const gestures = $derived(paneGestures(viewport))
</script>

<div class="pane" {...gestures} role="img" aria-label={label}>
  <div
    class="layer"
    style:transform={`translate(${viewport.panX}px, ${viewport.panY}px) scale(${viewport.zoom})`}
    style:--zoom={viewport.zoom}
  >
    {#if image}
      <canvas
        use:paintRaster={image}
        style:width={`${width}px`}
        style:height={`${height}px`}
        style:image-rendering={pixelated ? 'pixelated' : null}
      ></canvas>
    {:else}
      <div class="placeholder" style:width={`${width}px`} style:height={`${height}px`}>
        <span>No result yet</span>
      </div>
    {/if}
  </div>
  <span class="pane-label">{label}</span>
</div>

<style>
  .pane {
    position: relative;
    overflow: hidden;
    background: var(--color-ground);
    touch-action: none;
    cursor: grab;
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
  .pane-label {
    position: absolute;
    top: 8px;
    left: 10px;
    font-size: 11px;
    color: var(--color-muted);
    background: color-mix(in srgb, var(--color-panel) 85%, transparent);
    padding: 2px 8px;
    border-radius: 4px;
    pointer-events: none;
  }
</style>
