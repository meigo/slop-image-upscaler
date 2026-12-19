<!-- src/App.svelte -->
<script lang="ts">
  import { onDestroy } from 'svelte'
  import Dropzone from './lib/Dropzone.svelte'
  import ControlsPanel from './lib/ControlsPanel.svelte'
  import CompareView from './lib/CompareView.svelte'
  import ImagePane from './lib/ImagePane.svelte'
  import { Viewport } from './lib/viewport.svelte'
  import { createImageLoader } from './lib/decode'
  import { MAX_PIXELS_APPLE_TOUCH, MAX_PIXELS_DESKTOP } from './lib/limits'
  import { isAppleTouch, saveToFilesAvailable } from './lib/share'
  import type { ExportFormat } from './lib/exportImage'
  import { UpscaleSession } from './lib/upscaleSession.svelte'
  import ShareReadyDialog from './lib/ShareReadyDialog.svelte'

  const loadImage = createImageLoader()
  const viewport = new Viewport()
  // ?cpu forces the WebAssembly path (manual QA of the fallback).
  const forceWasm = new URLSearchParams(location.search).has('cpu')
  // iPhone/iPad: Safari's 16.7 MP canvas limit, and only the light model (see modelAvailable).
  const appleTouch = isAppleTouch(navigator.userAgent, navigator.platform, navigator.maxTouchPoints)
  const maxPixels = appleTouch ? MAX_PIXELS_APPLE_TOUCH : MAX_PIXELS_DESKTOP

  const session = new UpscaleSession(maxPixels, forceWasm)
  const { saver } = session
  onDestroy(() => session.dispose())
  const original = $derived(session.original)
  const result = $derived(session.result)
  const scale = $derived(session.scale)
  const error = $derived(session.error)
  const tooBig = $derived(session.tooBig)
  let mode = $state<'split' | 'side'>('side')
  let format = $state<ExportFormat>('image/png')
  let quality = $state(0.92)
  let dropError = $state<string | null>(null)
  const saveToFiles = saveToFilesAvailable()
  let dropping = $state(false)
  let viewsW = $state(0)
  let viewsH = $state(0)
  let imageInput: HTMLInputElement

  // View space = output pixels, known before the run so the panes don't jump when it lands.
  const viewW = $derived(
    original && !session.validation ? session.target.width : (original?.width ?? 0),
  )
  const viewH = $derived(
    original && !session.validation ? session.target.height : (original?.height ?? 0),
  )
  const twoColumn = $derived(mode === 'side')

  function fit() {
    const cw = twoColumn ? (viewsW - 2) / 2 : viewsW
    if (viewW && cw > 0) viewport.fitTo(cw, viewsH, viewW, viewH)
  }
  // Refit when the image, scale or layout changes, unless the user has zoomed/panned.
  $effect(() => {
    void [viewW, viewH, viewsW, viewsH, twoColumn]
    if (!viewport.touched) fit()
  })

  async function handleFile(file: File) {
    try {
      const img = await loadImage(file)
      if (!img) return
      session.replace(img, file.name)
      dropError = null
      viewport.touched = false
    } catch {
      dropError = "That file isn't an image this browser can open."
      if (original) session.error = { text: dropError, retry: false }
    }
  }

  async function copy() {
    if (!result || session.blending || session.running) return
    session.error = null
    const failure = await saver.copy(result)
    if (failure) session.error = { text: failure, retry: false }
  }

  async function save() {
    if (!result || session.blending || session.running) return
    session.error = null
    const failure = await saver.save(
      result,
      session.sourceName,
      session.custom ?? scale,
      format,
      quality,
      saveToFiles,
    )
    if (failure) session.error = { text: failure, retry: false }
  }

  // Drop and paste work over the editor too (the Dropzone owns them on the start screen).
  const hasFiles = (e: DragEvent) => !!e.dataTransfer?.types.includes('Files')
  function editorDragOver(e: DragEvent) {
    if (!original || !hasFiles(e)) return
    e.preventDefault()
    dropping = true
  }
  function editorDrop(e: DragEvent) {
    if (!original || !hasFiles(e)) return
    e.preventDefault()
    dropping = false
    const f = e.dataTransfer?.files?.[0]
    if (f) void handleFile(f)
  }
  function editorPaste(e: ClipboardEvent) {
    if (!original) return
    const item = [...(e.clipboardData?.items ?? [])].find((i) => i.type.startsWith('image/'))
    const f = item?.getAsFile()
    if (f) void handleFile(f)
  }
</script>

<svelte:window
  ondragover={editorDragOver}
  ondragleave={(e) => {
    if (!e.relatedTarget) dropping = false
  }}
  ondrop={editorDrop}
  onpaste={editorPaste}
/>
<input
  type="file"
  accept="image/*"
  hidden
  bind:this={imageInput}
  onchange={() => {
    const f = imageInput.files?.[0]
    if (f) void handleFile(f)
    imageInput.value = ''
  }}
/>

{#if !original}
  <main class="empty">
    <div class="intro">
      <h1>slop-image-upscaler</h1>
      <p>
        Upscale with Real-ESRGAN or resize to exact dimensions in your browser. Nothing is uploaded.
      </p>
      <Dropzone onfile={handleFile} error={dropError} />
    </div>
  </main>
{:else}
  <div class="app-grid">
    <div class="views" class:side={twoColumn} bind:clientWidth={viewsW} bind:clientHeight={viewsH}>
      {#if mode === 'split'}
        <CompareView {original} {result} {viewport} width={viewW} height={viewH} />
      {:else}
        <ImagePane
          image={original}
          label="Original"
          {viewport}
          width={viewW}
          height={viewH}
          pixelated
        />
        <ImagePane image={result} label="Result" {viewport} width={viewW} height={viewH} />
      {/if}
      {#if session.stage}<span class="stage-pill">{session.stage}</span>{/if}
    </div>
    <aside class="panel">
      <ControlsPanel
        {session}
        oncopy={copy}
        bind:mode
        bind:format
        bind:quality
        {appleTouch}
        hasResult={!!result && !saver.busy && !session.blending}
        inputSize={original}
        saveNotice={saver.notice}
        onsave={save}
        onfit={() => {
          viewport.touched = false
          fit()
        }}
        onnew={() => imageInput.click()}
      />
    </aside>
  </div>
  {#if dropping}<div class="drop-overlay"><span>Drop to open</span></div>{/if}
  {#if error}
    <div class="toast" role="alert">
      {error.text}
      {#if error.retry}<button class="retry" onclick={() => session.upscale()}>Retry</button>{/if}
      <button onclick={() => (session.error = null)} aria-label="Dismiss">×</button>
    </div>
  {/if}
  {#if tooBig}
    <div class="scrim">
      <div class="dialog" role="dialog" aria-modal="true" aria-labelledby="too-big-title">
        <h2 id="too-big-title">Image too large for ×{scale}</h2>
        <p>
          {original.width}×{original.height} would produce
          {original.width * scale}×{original.height * scale}. Downscale the input to
          {tooBig.w}×{tooBig.h} first?
        </p>
        <div class="actions">
          <button onclick={() => (session.tooBig = null)}>Cancel</button>
          <button class="btn-primary" onclick={() => session.acceptDownscale()}
            >Downscale and upscale</button
          >
        </div>
      </div>
    </div>
  {/if}
{/if}

{#if saver.ready}
  <ShareReadyDialog
    file={saver.ready.file}
    error={saver.ready.error}
    onclose={(status) => {
      saver.ready = null
      if (status) saver.notice = status
    }}
  />
{/if}

<style>
  .app-grid {
    display: grid;
    grid-template-columns: 1fr 300px;
    grid-template-rows: minmax(0, 1fr);
    height: 100vh;
    height: 100dvh;
  }
  .views {
    display: grid;
    min-width: 0;
    position: relative;
    background: var(--color-ground);
  }
  .views.side {
    grid-template-columns: 1fr 1fr;
    gap: 2px;
  }
  .stage-pill {
    position: absolute;
    bottom: 1rem;
    left: 50%;
    transform: translateX(-50%);
    background: var(--color-panel);
    border: 1px solid var(--color-line);
    color: var(--color-muted);
    font-size: 12px;
    padding: 4px 12px;
    border-radius: 999px;
    pointer-events: none;
    font-variant-numeric: tabular-nums;
  }
  .panel {
    overflow-y: auto;
    border-left: 1px solid var(--color-line);
    background: var(--color-panel);
  }
  .empty {
    height: 100vh;
    height: 100dvh;
    display: flex;
    align-items: center;
    justify-content: center;
  }
  .intro {
    max-width: 440px;
    text-align: center;
  }
  .intro h1 {
    font-size: 20px;
    font-weight: 600;
    color: var(--color-text);
    margin: 0 0 0.5rem;
  }
  .intro p {
    font-size: 14px;
    color: var(--color-muted);
    line-height: 1.55;
    margin: 0 0 1.5rem;
  }
  .drop-overlay {
    position: fixed;
    inset: 0;
    display: flex;
    align-items: center;
    justify-content: center;
    border: 2px dashed var(--color-accent);
    background: color-mix(in srgb, var(--color-accent) 20%, transparent);
    pointer-events: none;
  }
  .drop-overlay span {
    background: var(--color-panel);
    border: 1px solid var(--color-line);
    color: var(--color-text);
    font-size: 14px;
    padding: 8px 16px;
    border-radius: 999px;
  }
  .toast {
    position: fixed;
    bottom: 1rem;
    right: 316px;
    max-width: 360px;
    background: var(--color-panel);
    border: 1px solid var(--color-danger);
    color: var(--color-text);
    font-size: 12px;
    padding: 8px 12px;
    border-radius: 6px;
    box-shadow: 0 10px 15px -3px rgb(0 0 0 / 0.4);
    display: flex;
    gap: 1rem;
    align-items: center;
  }
  .toast button[aria-label='Dismiss'] {
    height: auto;
    padding: 0;
    background: none;
    border: none;
    color: var(--color-muted);
    font-size: 16px;
  }
  .scrim {
    position: fixed;
    inset: 0;
    display: flex;
    align-items: center;
    justify-content: center;
    background: rgb(0 0 0 / 0.5);
  }
  .dialog {
    max-width: 380px;
    background: var(--color-panel);
    border: 1px solid var(--color-line);
    border-radius: 8px;
    padding: 16px;
    font-size: 12px;
  }
  .dialog h2 {
    margin: 0 0 8px;
    font-size: 14px;
    font-weight: 600;
  }
  .dialog p {
    margin: 0 0 16px;
    color: var(--color-muted);
    line-height: 1.5;
  }
  .actions {
    display: flex;
    justify-content: flex-end;
    gap: 6px;
  }
  @media (max-width: 640px) {
    .app-grid {
      grid-template-columns: minmax(0, 1fr);
      grid-template-rows: minmax(0, 1fr) min(48dvh, 360px);
    }
    .views {
      min-height: 0;
    }
    .panel {
      border-left: 0;
      border-top: 1px solid var(--color-line);
    }
    .toast {
      left: 12px;
      right: 12px;
    }
    .intro,
    .dialog {
      padding: 16px;
    }
  }
</style>
