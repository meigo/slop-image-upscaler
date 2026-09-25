export interface RasterImage {
  width: number
  height: number
  data: Uint8ClampedArray // RGBA, length = width*height*4
}

export type Ep = 'webgpu' | 'wasm'
