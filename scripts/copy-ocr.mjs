// Serves the slip reader's files from this site, so photos never involve another service.
import { copyFileSync, mkdirSync } from "node:fs";

const files = {
  "tesseract.js/dist/worker.min.js": "worker.min.js",
  "@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz": "eng.traineddata.gz",
  // The reader picks one of these to suit the device.
  "tesseract.js-core/tesseract-core-lstm.wasm.js": "tesseract-core-lstm.wasm.js",
  "tesseract.js-core/tesseract-core-simd-lstm.wasm.js": "tesseract-core-simd-lstm.wasm.js",
  "tesseract.js-core/tesseract-core-relaxedsimd-lstm.wasm.js": "tesseract-core-relaxedsimd-lstm.wasm.js",
};
mkdirSync("public/ocr", { recursive: true });
for (const [from, to] of Object.entries(files)) copyFileSync(`node_modules/${from}`, `public/ocr/${to}`);
