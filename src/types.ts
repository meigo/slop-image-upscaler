export interface RasterImage {
  width: number
  height: number
  // ArrayBuffer-backed (not SharedArrayBuffer), so it goes straight into ImageData without a copy.
  data: Uint8ClampedArray<ArrayBuffer> // RGBA, length = width*height*4
}

export type Ep = 'webgpu' | 'wasm'
export type ModelId = 'general' | 'anime' | 'photo'
