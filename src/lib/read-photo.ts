"use client";

import { isComplete, isTailgate, parseSlip } from "./slip";

/** Reads the text in a photo of a bet slip. Everything happens on this device. */
const MAX_PIXELS = 6_000_000;

/**
 * Turns any slip into dark text on white. Each pixel is compared with its own
 * surroundings, because one cutoff for the whole picture loses gray text on a
 * tinted card and anything in shadow.
 */
export function clean(d: Uint8ClampedArray, width: number, height: number) {
  const count = width * height;
  let total = 0;
  for (let i = 0; i < d.length; i += 4) total += (d[i] + d[i + 1] + d[i + 2]) / 3;
  const dark = total / count < 128;
  // Colored prices stand out most in the brightest channel on black, the darkest on white.
  const ink = new Uint8Array(count);
  for (let k = 0, i = 0; k < count; k++, i += 4) {
    ink[k] = dark ? 255 - Math.max(d[i], d[i + 1], d[i + 2]) : Math.min(d[i], d[i + 1], d[i + 2]);
  }
  // Running totals give any square's average in four lookups.
  const w = width + 1;
  const sums = new Float64Array(w * (height + 1));
  for (let y = 0; y < height; y++) {
    let row = 0;
    for (let x = 0; x < width; x++) {
      row += ink[y * width + x];
      sums[(y + 1) * w + x + 1] = sums[y * w + x + 1] + row;
    }
  }
  const r = Math.max(8, Math.round(width / 50));
  for (let y = 0; y < height; y++) {
    const [top, bottom] = [Math.max(0, y - r), Math.min(height, y + r + 1)];
    for (let x = 0; x < width; x++) {
      const [left, right] = [Math.max(0, x - r), Math.min(width, x + r + 1)];
      const around = (sums[bottom * w + right] - sums[top * w + right] - sums[bottom * w + left] + sums[top * w + left]) / ((bottom - top) * (right - left));
      const k = y * width + x;
      const i = k * 4;
      // Slightly darker than its surroundings is noise; clearly darker is text.
      d[i] = d[i + 1] = d[i + 2] = 255 - Math.min(255, Math.max(0, around - ink[k] - 12) * 6);
      d[i + 3] = 255;
    }
  }
}

async function prepare(file: File): Promise<HTMLCanvasElement> {
  const image = await createImageBitmap(file);
  const scale = Math.min(image.width < 1200 ? 2 : 1, Math.sqrt(MAX_PIXELS / (image.width * image.height)));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(image.width * scale);
  canvas.height = Math.round(image.height * scale);
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context) throw new Error("No canvas");
  context.drawImage(image, 0, 0, canvas.width, canvas.height);
  image.close();
  const pixels = context.getImageData(0, 0, canvas.width, canvas.height);
  clean(pixels.data, canvas.width, canvas.height);
  context.putImageData(pixels, 0, 0);
  return canvas;
}

export async function readPhoto(file: File, onProgress: (fraction: number) => void): Promise<{ text: string; sparse: string }> {
  const [{ createWorker, PSM }, canvas] = await Promise.all([import("tesseract.js"), prepare(file)]);
  const worker = await createWorker("eng", 1, {
    workerPath: "/ocr/worker.min.js",
    corePath: "/ocr",
    langPath: "/ocr",
    workerBlobURL: false,
    logger: (m) => { if (m.status === "recognizing text") onProgress(m.progress); },
  });
  try {
    // One column of text, so a price stays on the same line as its pick.
    await worker.setParameters({ tessedit_pageseg_mode: PSM.SINGLE_COLUMN });
    const { text } = (await worker.recognize(canvas)).data;
    if (!isTailgate(text) && isComplete(parseSlip(text))) return { text, sparse: "" };
    // Words scattered around a card, such as team codes and a status badge, need another look.
    await worker.setParameters({ tessedit_pageseg_mode: PSM.SPARSE_TEXT });
    return { text, sparse: (await worker.recognize(canvas)).data.text };
  } finally {
    await worker.terminate();
  }
}
