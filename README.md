# slop-image-upscaler

Upscale photos and anime/illustrations ×2 or ×4 in the browser with Real-ESRGAN. Runs on your
GPU via WebGPU (WebAssembly fallback); nothing is uploaded.

## Develop

    npm install
    npm run dev          # http://localhost:5173  (?cpu forces the WebAssembly path)
    npm test && npm run check && npm run lint
    npm run deploy       # Cloudflare Workers static assets

## Models

| Model                      | Source                                                                                                                                | License      |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- | ------------ |
| realesr-general-x4v3       | xinntao/Real-ESRGAN, exported by `tools/export_onnx.py`                                                                               | BSD-3-Clause |
| RealESRGAN_x4plus_anime_6B | xinntao/Real-ESRGAN, exported by `tools/export_onnx.py`                                                                               | BSD-3-Clause |
| RealESRGAN_x4plus          | xinntao/Real-ESRGAN, ONNX from huggingface.co/SceneWorks/real-esrgan-onnx (validated against PyTorch by `tools/export_onnx.py check`) | BSD-3-Clause |

Re-export: `uv run tools/export_onnx.py export`.

Real-ESRGAN © 2021 Xintao Wang — BSD 3-Clause License, https://github.com/xinntao/Real-ESRGAN/blob/master/LICENSE

## License

MIT
