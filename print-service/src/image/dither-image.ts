import getPixels from 'get-pixels';
import EscposImage from 'escpos/image';
import type { Image as EscposImageType } from 'escpos';

export interface DitherOptions {
  dither?: boolean;
  threshold?: number;
  maxWidth?: number;
  maxHeight?: number | null;
  aspectFix?: number;
}

interface PixelBuffer {
  data: Uint8Array | number[];
  shape: [number, number, number];
}

function toGray(r: number, g: number, b: number, a: number): number {
  if (a === 0) return 255;
  return 0.299 * r + 0.587 * g + 0.114 * b;
}

export function fitSize(
  srcW: number,
  srcH: number,
  maxWidth?: number,
  maxHeight?: number | null,
  aspectFix = 1,
): { width: number; height: number } {
  let scale = 1;
  if (maxWidth && srcW > maxWidth) scale = Math.min(scale, maxWidth / srcW);
  if (maxHeight && srcH > maxHeight) scale = Math.min(scale, maxHeight / srcH);
  if (scale >= 1 && aspectFix === 1) return { width: srcW, height: srcH };
  return {
    width: Math.max(1, Math.round(srcW * scale)),
    height: Math.max(1, Math.round(srcH * scale * aspectFix)),
  };
}

function resizePixels(pixels: PixelBuffer, dstW: number, dstH: number): PixelBuffer {
  const srcW = pixels.shape[0];
  const srcH = pixels.shape[1];
  const colors = pixels.shape[2];
  const src = pixels.data;
  const dst = new Uint8Array(dstW * dstH * colors);
  const xRatio = srcW / dstW;
  const yRatio = srcH / dstH;

  for (let y = 0; y < dstH; y++) {
    for (let x = 0; x < dstW; x++) {
      const srcX = (x + 0.5) * xRatio - 0.5;
      const srcY = (y + 0.5) * yRatio - 0.5;
      const x0 = Math.max(0, Math.floor(srcX));
      const y0 = Math.max(0, Math.floor(srcY));
      const x1 = Math.min(x0 + 1, srcW - 1);
      const y1 = Math.min(y0 + 1, srcH - 1);
      const xL = srcX - x0;
      const yL = srcY - y0;
      const dstOffset = (y * dstW + x) * colors;

      for (let c = 0; c < colors; c++) {
        const i00 = (y0 * srcW + x0) * colors + c;
        const i10 = (y0 * srcW + x1) * colors + c;
        const i01 = (y1 * srcW + x0) * colors + c;
        const i11 = (y1 * srcW + x1) * colors + c;
        dst[dstOffset + c] = Math.round(
          (1 - xL) * (1 - yL) * src[i00] +
          xL * (1 - yL) * src[i10] +
          (1 - xL) * yL * src[i01] +
          xL * yL * src[i11],
        );
      }
    }
  }

  return { data: dst, shape: [dstW, dstH, colors] };
}

function floydSteinberg(gray: Float32Array, width: number, height: number, threshold: number): number[] {
  const buf = new Float32Array(gray);
  const out = new Array<number>(width * height);

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = y * width + x;
      const old = buf[i];
      const value = old < threshold ? 0 : 255;
      out[i] = value === 0 ? 1 : 0;
      const err = old - value;

      if (x + 1 < width) buf[i + 1] += err * 7 / 16;
      if (y + 1 < height) {
        if (x > 0) buf[i + width - 1] += err * 3 / 16;
        buf[i + width] += err * 5 / 16;
        if (x + 1 < width) buf[i + width + 1] += err * 1 / 16;
      }
    }
  }

  return out;
}

function thresholdBinary(gray: Float32Array, width: number, height: number, threshold: number): number[] {
  const out = new Array<number>(width * height);
  for (let i = 0; i < out.length; i++) {
    out[i] = gray[i] < threshold ? 1 : 0;
  }
  return out;
}

function readPixels(filePath: string): Promise<PixelBuffer> {
  return new Promise((resolve, reject) => {
    getPixels(filePath, (err, pixels) => {
      if (err) reject(err);
      else resolve(pixels);
    });
  });
}

export async function loadDitherImage(filePath: string, options: DitherOptions = {}): Promise<EscposImageType> {
  const {
    dither = true,
    threshold = 128,
    maxWidth = 384,
    maxHeight = null,
    aspectFix = 1,
  } = options;

  let pixels: PixelBuffer = await readPixels(filePath);
  const srcW = pixels.shape[0];
  const srcH = pixels.shape[1];
  const fit = fitSize(srcW, srcH, maxWidth, maxHeight, aspectFix);

  if (fit.width !== srcW || fit.height !== srcH) {
    pixels = resizePixels(pixels, fit.width, fit.height);
  }

  const width = fit.width;
  const height = fit.height;
  const colors = pixels.shape[2];
  const gray = new Float32Array(width * height);

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const offset = (y * width + x) * colors;
      gray[y * width + x] = toGray(
        pixels.data[offset],
        pixels.data[offset + 1],
        pixels.data[offset + 2],
        colors > 3 ? pixels.data[offset + 3] : 255,
      );
    }
  }

  const data = dither
    ? floydSteinberg(gray, width, height, threshold)
    : thresholdBinary(gray, width, height, threshold);

  const image = Object.create(EscposImage.prototype) as EscposImageType;
  image.pixels = pixels;
  image.data = data;
  image.scaledFrom = { width: srcW, height: srcH };
  image.scaledTo = { width, height };
  return image;
}
