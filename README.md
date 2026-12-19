# slop-image-upscaler

Upscale photos and illustrations with [Real-ESRGAN](https://github.com/xinntao/Real-ESRGAN)
or resize them with Lanczos, bicubic or nearest-neighbour filtering. Drop, paste or open an image to start.

**[Open Slop Image Upscaler](https://slop-image-upscaler.meigo.workers.dev/)**

Processing runs in your browser. Your images stay on your device. AI models download on demand
and are cached when browser storage is available. Conventional resizing works without a model.

![Split view of a line drawing with the original on the left and the ×4 Anime result on the right. The updated panel shows size presets, AI strength, Copy image and Save image.](docs/ui-screenshot.webp)

## Features

- **Three AI models**
  - **General (fast)** — realesr-general-x4v3, 4.9 MB, the default
  - **Anime / illustration** — RealESRGAN_x4plus_anime_6B, 18 MB, unavailable on iPhone and iPad
  - **Photo (high quality)** — RealESRGAN_x4plus, 67 MB, fetched from Hugging Face on first use,
    unavailable on iPhone and iPad
- **Custom size.** Choose ×2, ×4 or Custom. Enter a percentage or edit either dimension in pixels.
  Unlock the aspect ratio to set width and height independently. AI accepts dimensions at least
  as large as the input. The models run at ×4 and other sizes use Lanczos filtering.
- **Conventional resizing.** Choose Lanczos, bicubic or nearest neighbour for enlarging or
  shrinking without loading a model. Nearest neighbour keeps pixel art sharp at integer scales.
- **AI strength.** After upscaling, move the slider between a bicubic resize of the original
  (0%) and the full model output (100%). Adjustments reuse the AI result.
- **Copy image.** Copy the current result as a PNG with transparency where clipboard permissions allow. The format and quality selectors apply to saved files.
- **Split and side-by-side compare views**, keep zoom and pan in sync. Use the wheel, drag or pinch. The original is drawn with sharp pixels so you see what the model started from.
- **Transparency preserved.** The alpha channel is carried through, and colour is filled in under
  transparent pixels so edges don't get a dark fringe.
- **Export** as PNG, JPEG (flattened onto white) or WebP, with a quality slider for the lossy
  formats.
- **AI progress** shows model download and tile counts. You can cancel an active resize or upscale.

## Limitations

- Output is limited to 8192 px on each side and 16.7 megapixels on iPhone and iPad. If an AI
  preset exceeds the limit, the app offers to shrink the input first. For custom sizes,
  enter smaller dimensions.
- On iPhone and iPad, General is the only AI model available because of memory limits.
  All three conventional filters remain available.
- WebAssembly can be much slower than WebGPU, especially with the Photo model.
- Small differences can appear at AI tile boundaries. See the [performance review](docs/performance-review.md)
  for measurements, image comparisons and test conditions.

## How it works

The browser decodes the image to RGBA. For conventional resizing, a dedicated worker resamples
the pixels directly. AI upscaling follows these steps.

1. Split the input into 512 px tiles on WebGPU or 256 px tiles on WebAssembly. Each tile has
   16 px of context on all sides, with reflection at the image edges.
2. Run the ×4 model with [ONNX Runtime Web](https://onnxruntime.ai/docs/tutorials/web/).
   The engine tries WebGPU first and falls back to WebAssembly. A GPU failure during inference
   triggers one retry on the CPU.
3. Write each tile's core into the output. The ×2 path uses [pica](https://github.com/nodeca/pica).
   Other custom scales use Lanczos filtering aligned across tile boundaries.
4. Resize transparency separately with bilinear filtering. When you adjust AI strength, a worker
   blends the model output with a bicubic resize of the original.

The multithreaded WebAssembly path needs a cross-origin-isolated page, so the site is served with
COOP/COEP headers (`public/_headers`). The runtime's own `.wasm` files load from jsDelivr, pinned
to the bundled version.

## Develop

    npm ci
    npm run dev          # http://localhost:5173  (?cpu forces the WebAssembly path)
    npm test && npm run check && npm run lint
    npm run format:check && npm run build
    npm run deploy       # Cloudflare Workers static assets

## Models

| Model                      | Source                                                                                                                                                                       | License      |
| -------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------ |
| realesr-general-x4v3       | xinntao/Real-ESRGAN, exported by `tools/export_onnx.py`                                                                                                                      | BSD-3-Clause |
| RealESRGAN_x4plus_anime_6B | xinntao/Real-ESRGAN, exported by `tools/export_onnx.py`                                                                                                                      | BSD-3-Clause |
| RealESRGAN_x4plus          | xinntao/Real-ESRGAN, ONNX from [SceneWorks/real-esrgan-onnx](https://huggingface.co/SceneWorks/real-esrgan-onnx) (validated against PyTorch by `tools/export_onnx.py check`) | BSD-3-Clause |

Re-export the bundled models with `uv run tools/export_onnx.py export`.

Real-ESRGAN © 2021 Xintao Wang — BSD 3-Clause License,
<https://github.com/xinntao/Real-ESRGAN/blob/master/LICENSE>

## License

[MIT](LICENSE)
