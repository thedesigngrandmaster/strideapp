import { createWorker, PSM } from "tesseract.js";

export interface OcrProgress {
  status: string;
  progress: number;
}

export interface OcrResult {
  text: string;
  rawText: string;
  confidence: number;
}

const SUPERSCRIPTS: Record<string, string> = {
  "⁰": "0",
  "¹": "1",
  "²": "2",
  "³": "3",
  "⁴": "4",
  "⁵": "5",
  "⁶": "6",
  "⁷": "7",
  "⁸": "8",
  "⁹": "9",
  "⁺": "+",
  "⁻": "-",
  "ⁿ": "n",
  "ˣ": "x",
};

const SUBSCRIPTS: Record<string, string> = {
  "₀": "0",
  "₁": "1",
  "₂": "2",
  "₃": "3",
  "₄": "4",
  "₅": "5",
  "₆": "6",
  "₇": "7",
  "₈": "8",
  "₉": "9",
  "₊": "+",
  "₋": "-",
};

function superscriptRun(value: string): string {
  return value.replace(/([⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻ⁿˣ]+)/g, (match) => {
    const converted = Array.from(match).map((char) => SUPERSCRIPTS[char] ?? char).join("");
    return converted.length === 1 ? `^${converted}` : `^{${converted}}`;
  });
}

function subscriptRun(value: string): string {
  return value.replace(/([₀₁₂₃₄₅₆₇₈₉₊₋]+)/g, (match) => {
    const converted = Array.from(match).map((char) => SUBSCRIPTS[char] ?? char).join("");
    return converted.length === 1 ? `_${converted}` : `_{${converted}}`;
  });
}

/**
 * Tesseract reads text well; math needs a little help. Keep the original in the
 * correction box and only normalize symbols that are safe to rewrite.
 */
export function normalizeOcrText(text: string): string {
  return subscriptRun(superscriptRun(text))
    .replace(/\u2212/g, "-")
    .replace(/\u00d7/g, "×")
    .replace(/\u00f7/g, "÷")
    .replace(/\u221a/g, "√")
    .replace(/\u222b/g, "∫")
    .replace(/\u2211/g, "∑")
    .replace(/\u03c0/g, "π")
    .replace(/\u03b1/g, "α")
    .replace(/\u03b2/g, "β")
    .replace(/\u03b8/g, "θ")
    .replace(/\u0394/g, "Δ")
    .replace(/\u2264/g, "≤")
    .replace(/\u2265/g, "≥")
    .replace(/\u2260/g, "≠")
    .replace(/\u2248/g, "≈")
    .replace(/[ \t]{2,}/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function otsuThreshold(gray: Uint8ClampedArray): number {
  const histogram = new Array<number>(256).fill(0);
  for (let index = 0; index < gray.length; index += 4) {
    histogram[gray[index]] += 1;
  }
  const total = gray.length / 4;
  let sum = 0;
  for (let value = 0; value < 256; value += 1) sum += value * histogram[value];
  let sumBackground = 0;
  let weightBackground = 0;
  let best = 0;
  let threshold = 127;
  for (let value = 0; value < 256; value += 1) {
    weightBackground += histogram[value];
    if (weightBackground === 0) continue;
    const weightForeground = total - weightBackground;
    if (weightForeground === 0) break;
    sumBackground += value * histogram[value];
    const meanBackground = sumBackground / weightBackground;
    const meanForeground = (sum - sumBackground) / weightForeground;
    const variance =
      weightBackground * weightForeground * (meanBackground - meanForeground) ** 2;
    if (variance > best) {
      best = variance;
      threshold = value;
    }
  }
  return threshold;
}

async function preprocess(image: Blob): Promise<Blob> {
  const bitmap = await createImageBitmap(image);
  const targetWidth = Math.max(1600, Math.min(2600, bitmap.width * 2));
  const scale = targetWidth / bitmap.width;
  const width = Math.round(bitmap.width * scale);
  const height = Math.round(bitmap.height * scale);
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context) return image;
  context.drawImage(bitmap, 0, 0, width, height);
  bitmap.close();

  const frame = context.getImageData(0, 0, width, height);
  const data = frame.data;
  const gray = new Uint8ClampedArray(data.length);
  let darkPixels = 0;
  for (let index = 0; index < data.length; index += 4) {
    const value = Math.round(data[index] * 0.299 + data[index + 1] * 0.587 + data[index + 2] * 0.114);
    gray[index] = value;
    if (value < 100) darkPixels += 1;
  }
  if (darkPixels > (data.length / 4) * 0.58) {
    // Photos of whiteboards often arrive inverted.
    for (let index = 0; index < gray.length; index += 4) {
      gray[index] = 255 - gray[index];
    }
  }
  const threshold = Math.max(110, Math.min(205, otsuThreshold(gray)));
  for (let index = 0; index < data.length; index += 4) {
    const value = gray[index] > threshold ? 255 : 0;
    data[index] = value;
    data[index + 1] = value;
    data[index + 2] = value;
    data[index + 3] = 255;
  }
  context.putImageData(frame, 0, 0);
  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob ?? image), "image/png", 0.92);
  });
}

export async function recognizeImage(
  input: File | Blob,
  onProgress?: (progress: OcrProgress) => void,
): Promise<OcrResult> {
  if (typeof navigator !== "undefined" && !navigator.onLine) {
    throw new Error("OCR needs a connection the first time it downloads its language data.");
  }
  onProgress?.({ status: "Preparing image", progress: 0.04 });
  const prepared = await preprocess(input);
  onProgress?.({ status: "Starting OCR engine", progress: 0.1 });
  const worker = await createWorker("eng", 1, {
    logger: (message) => {
      if (
        message.status === "recognizing text" ||
        message.status === "loading language traineddata" ||
        message.status === "initializing api"
      ) {
        onProgress?.({
          status: message.status === "recognizing text" ? "Reading text and symbols" : "Loading OCR model",
          progress: Math.max(0.1, Math.min(0.98, message.progress || 0)),
        });
      }
    },
  });
  try {
    await worker.setParameters({
      tessedit_pageseg_mode: PSM.SPARSE_TEXT,
      preserve_interword_spaces: "1",
      user_defined_dpi: "300",
    });
    const result = await worker.recognize(prepared);
    const rawText = result.data.text ?? "";
    const text = normalizeOcrText(rawText);
    onProgress?.({ status: "Done", progress: 1 });
    return {
      text,
      rawText,
      confidence: Math.round(result.data.confidence ?? 0),
    };
  } finally {
    await worker.terminate();
  }
}

export function canvasToBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error("Could not export the sketch."));
    }, "image/png");
  });
}
