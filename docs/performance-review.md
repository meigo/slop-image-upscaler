# Upscaler review, December 2026

## What changed

The native ×4 path writes each cropped model tile directly into the output. A 512 px tile with 16 px of context on each edge previously needed another 18.06 MiB of RGBA storage. The ×2 path still uses padded RGBA tiles for Lanczos filtering.

Alpha interpolation reads and writes the existing RGBA buffers. At the desktop limit of 8192 × 8192, this saves 68 MiB of channel allocations at ×4 and 80 MiB at ×2. Images with partial transparency and no completely transparent pixels also skip colour propagation. The model loader fills one buffer of the expected size as chunks arrive. Browser caches, canvases, model tensors and GPU allocations still contribute to total memory.

## Browser measurements

Headless Chrome 159 on Apple M4 Pro, 24 GB, production build. Each model ran in a fresh browser for each backend. ONNX Runtime 1.30.0 and the Photo model were served from local files through browser request interception. General and Anime used the app's bundled files. The first run used a 320 × 240 synthetic colour and line pattern crossing a CPU tile boundary. The warm runs used a 128 × 128 illustration, then a 128 × 128 transparent logo. All outputs were ×4.

| Model | Backend | First run | Illustration | Logo | First run peak renderer RSS |
| --- | --- | ---: | ---: | ---: | ---: |
| General | WebGPU | 1.23 s | 77 ms | 72 ms | 675 MiB |
| Anime | WebGPU | 3.09 s | 185 ms | 176 ms | 812 MiB |
| Photo | WebGPU | 4.06 s | 482 ms | 476 ms | 798 MiB |
| General | WASM | 1.77 s | 223 ms | 236 ms | 659 MiB |
| Anime | WASM | 5.57 s | 995 ms | 970 ms | 1348 MiB |
| Photo | WASM | 15.75 s | 3475 ms | 3401 ms | 1171 MiB |

Times run from the Upscale click to the result canvas appearing and include browser automation overhead. Memory sums resident sizes of Chrome renderer processes sampled every 150 ms. It excludes the separate GPU process and may miss short peaks. Each cell represents one run. The baseline CPU first runs took 1.53, 5.80 and 13.29 seconds respectively. There was no consistent speedup across models. Other browser checks overlapped some runs.

## Fidelity

- All nine CPU outputs exactly matched the decoded canvas pixels from the first review pass. The GPU and CPU results differed by at most one channel level on the two small inputs.
- For the pattern, a test-only worker used a 384 px CPU tile to process the entire input at once. Compared with that reference, the normal 256 px tiles produced mean absolute RGB differences of 0.09, 0.25 and 0.65 on a 0–255 scale for General, Anime and Photo in a 16 px strip centred on the join. Peak differences across the image reached 5, 12 and 19. The existing padding remains unchanged. Check high-contrast details at joins when evaluating larger tiles or different padding.
- A separate WebGPU check reduced SciPy's 1024 × 768 wildlife photograph to 256 × 192 with Lanczos, then compared ×4 reconstructions with the original. RGB PSNR was 24.14 dB for General, 23.13 for Anime, 23.31 for Photo and 25.50 for plain Lanczos. This measures pixel agreement on a single photograph. Perceived sharpness and preferred style can differ.

## Recovery and devices

A test-only worker threw on its first WebGPU inference. The job completed on WASM and the next image reused that CPU session. Chrome with an emulated iPhone 13 viewport also completed a large-image downscale confirmation, cancellation, replacement, ×2 run, split view and offline ×4 rerun in a warm session. The runtime still loads from jsDelivr on a cold start. Physical Safari memory limits, actual hardware device loss and live CDN availability remain unverified.
