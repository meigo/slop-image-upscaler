<script lang="ts">
  import { Lock, LockOpen } from '@lucide/svelte'
  import type { Size } from '../types'
  import { scaledSize } from './outputSize'
  let {
    input,
    size,
    disabled,
    onchange,
  }: {
    input: Size
    size: Size
    disabled: boolean
    onchange: (size: Size) => void
  } = $props()
  let locked = $state(true)
  let percent = $state<number | null>(null)
  function edit(axis: 'width' | 'height', value: number) {
    percent = null
    const next = { ...size, [axis]: value }
    if (locked) {
      const other = axis === 'width' ? 'height' : 'width'
      next[other] = Math.max(1, Math.round((value * input[other]) / input[axis]))
    }
    onchange(next)
  }
</script>

<div class="dimensions">
  <label
    >Width (px)
    <input
      type="number"
      min="1"
      step="1"
      {disabled}
      value={size.width || ''}
      oninput={(e) => edit('width', e.currentTarget.valueAsNumber)}
    />
  </label>
  <button
    {disabled}
    aria-label="Lock aspect ratio"
    aria-pressed={locked}
    title={locked ? 'Unlock aspect ratio' : 'Lock aspect ratio'}
    onclick={() => {
      locked = !locked
      if (locked) edit('width', size.width)
    }}
  >
    {#if locked}<Lock size={14} />{:else}<LockOpen size={14} />{/if}
  </button>
  <label
    >Height (px)
    <input
      type="number"
      min="1"
      step="1"
      {disabled}
      value={size.height || ''}
      oninput={(e) => edit('height', e.currentTarget.valueAsNumber)}
    />
  </label>
</div>
{#if locked}
  <label class="percent"
    >Scale (%)
    <input
      type="number"
      min="0.01"
      step="any"
      {disabled}
      value={percent ?? (size.width ? Number(((size.width / input.width) * 100).toFixed(2)) : '')}
      oninput={(e) => {
        percent = e.currentTarget.valueAsNumber
        onchange(percent > 0 ? scaledSize(input, percent) : { width: 0, height: 0 })
      }}
    />
  </label>
{/if}

<style>
  .dimensions {
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr);
    gap: 8px;
    align-items: end;
    margin: 8px 0;
  }
  label {
    display: grid;
    gap: 4px;
    color: var(--color-muted);
  }
  .percent {
    grid-template-columns: 1fr 112px;
    align-items: center;
  }
  input {
    min-width: 0;
    width: 100%;
    height: var(--ctl-h);
    background: var(--color-ground);
    color: var(--color-text);
    border: 1px solid var(--color-line);
    border-radius: 5px;
    padding: 0 6px;
    box-sizing: border-box;
    font: inherit;
    font-variant-numeric: tabular-nums;
  }
  button {
    padding: 0 8px;
    display: grid;
    place-items: center;
  }
</style>
