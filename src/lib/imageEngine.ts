/**
 * LightWave image engine (web edition).
 * Real per-pixel processing: tone, colour, lift/gamma/gain, 3D LUT, vignette, sharpen.
 * The Windows edition implements the same pipeline in native C++ (windows/native/ImageEngine).
 */
import type { Cube } from "./cube";
import { sampleCube } from "./cube";

export type V3 = [number, number, number];

export interface Adj {
  exposure: number; // -3..3 EV
  contrast: number; // -100..100
  highlights: number; // -100..100
  shadows: number; // -100..100
  saturation: number; // -100..100
  vibrance: number; // -100..100
  temperature: number; // -100..100
  tint: number; // -100..100
  lift: V3; // -100..100 per channel
  gamma: V3;
  gain: V3;
  vignette: number; // 0..100
  sharpen: number; // 0..100
  mono: boolean;
  lutIntensity: number; // 0..100
}

export const NEUTRAL: Adj = {
  exposure: 0, contrast: 0, highlights: 0, shadows: 0, saturation: 0, vibrance: 0,
  temperature: 0, tint: 0, lift: [0, 0, 0], gamma: [0, 0, 0], gain: [0, 0, 0],
  vignette: 0, sharpen: 0, mono: false, lutIntensity: 100,
};

export const PRESETS: { name: string; adj: Partial<Adj> }[] = [
  { name: "Original", adj: {} },
  { name: "Vivid", adj: { contrast: 15, saturation: 25, vibrance: 30, shadows: 10 } },
  { name: "Warm Film", adj: { temperature: 28, tint: 6, contrast: 10, saturation: -8, shadows: 18, vignette: 25 } },
  { name: "Cool Teal", adj: { temperature: -25, tint: -6, contrast: 14, saturation: 6, lift: [-6, 2, 8], gain: [8, 0, -6] } },
  { name: "Cinematic", adj: { contrast: 22, saturation: -12, lift: [-4, 3, 8], gain: [14, 4, -10], gamma: [0, 0, 4], vignette: 35 } },
  { name: "Faded", adj: { contrast: -18, lift: [10, 10, 10], saturation: -18, highlights: -12 } },
  { name: "High Key", adj: { exposure: 0.5, contrast: -10, shadows: 40, highlights: -25, saturation: -6 } },
  { name: "Noir", adj: { mono: true, contrast: 35, vignette: 45, exposure: -0.1 } },
  { name: "Portrait Soft", adj: { exposure: 0.12, contrast: -8, highlights: -18, shadows: 18, temperature: 8, saturation: 4, vibrance: 22, vignette: 12 } },
  { name: "Golden Hour", adj: { exposure: 0.18, contrast: 8, highlights: -16, shadows: 12, temperature: 26, tint: 5, saturation: 12, vibrance: 18, vignette: 18 } },
  { name: "Arctic Blue", adj: { contrast: 16, temperature: -28, tint: -4, saturation: -8, vibrance: 12, lift: [-3, 2, 10], gain: [4, 2, 12] } },
  { name: "Matte Film", adj: { contrast: -22, highlights: -14, shadows: 18, saturation: -16, lift: [9, 9, 10], vignette: 18 } },
  { name: "Teal & Orange", adj: { contrast: 20, saturation: 8, vibrance: 18, lift: [-5, 1, 9], gamma: [0, 2, -2], gain: [13, 4, -9], vignette: 28 } },
  { name: "Clean Product", adj: { exposure: 0.16, contrast: 10, highlights: -12, shadows: 12, saturation: -4, vibrance: 8, sharpen: 18 } },
  { name: "Pastel", adj: { contrast: -18, saturation: -10, vibrance: 14, highlights: -20, shadows: 16, lift: [8, 7, 10], gamma: [3, 2, 4] } },
];

export function mergeAdj(p: Partial<Adj>): Adj {
  return {
    ...NEUTRAL, ...p,
    lift: p.lift ?? [0, 0, 0], gamma: p.gamma ?? [0, 0, 0], gain: p.gain ?? [0, 0, 0],
  };
}

const clamp01 = (x: number) => (x < 0 ? 0 : x > 1 ? 1 : x);

/** Colour-only pipeline for one pixel (values 0..1). Writes into out. Also used to bake .cube LUTs. */
export function gradePixel(r: number, g: number, b: number, a: Adj, out: V3, lut?: Cube | null) {
  const ex = Math.pow(2, a.exposure);
  r *= ex; g *= ex; b *= ex;
  const t = a.temperature / 100;
  const ti = a.tint / 100;
  r += t * 0.12 + ti * 0.04;
  b += -t * 0.12 + ti * 0.04;
  g += -ti * 0.08;

  const c: V3 = [clamp01(r), clamp01(g), clamp01(b)];
  for (let i = 0; i < 3; i++) {
    const lift = a.lift[i] / 250;
    const gain = 1 + a.gain[i] / 200;
    const gm = Math.pow(2, a.gamma[i] / 100);
    let v = c[i];
    v = clamp01(gain * (v + lift * (1 - v)));
    c[i] = gm === 1 ? v : Math.pow(v, 1 / gm);
  }
  r = c[0]; g = c[1]; b = c[2];

  let L = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  if (a.shadows || a.highlights) {
    const sw = (1 - L) * (1 - L);
    const hw = L * L;
    const d = (a.shadows / 100) * 0.28 * sw + (a.highlights / 100) * 0.28 * hw;
    r += d; g += d; b += d;
  }
  if (a.contrast) {
    const k = 1 + a.contrast / 100;
    r = (r - 0.5) * k + 0.5; g = (g - 0.5) * k + 0.5; b = (b - 0.5) * k + 0.5;
  }
  r = clamp01(r); g = clamp01(g); b = clamp01(b);
  L = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  if (a.mono) {
    r = g = b = L;
  } else {
    let s = 1 + a.saturation / 100;
    if (a.vibrance) {
      const mx = Math.max(r, g, b), mn = Math.min(r, g, b);
      s *= 1 + (a.vibrance / 100) * (1 - (mx - mn));
    }
    if (s !== 1) {
      r = L + (r - L) * s; g = L + (g - L) * s; b = L + (b - L) * s;
    }
  }
  r = clamp01(r); g = clamp01(g); b = clamp01(b);
  if (lut && a.lutIntensity > 0) {
    const o = sampleCube(lut, r, g, b);
    const k = a.lutIntensity / 100;
    r += (o[0] - r) * k; g += (o[1] - g) * k; b += (o[2] - b) * k;
  }
  out[0] = clamp01(r); out[1] = clamp01(g); out[2] = clamp01(b);
}

export function isNeutral(a: Adj, lut?: Cube | null): boolean {
  return (
    !lut && !a.mono && a.exposure === 0 && a.contrast === 0 && a.highlights === 0 && a.shadows === 0 &&
    a.saturation === 0 && a.vibrance === 0 && a.temperature === 0 && a.tint === 0 &&
    a.vignette === 0 && a.sharpen === 0 &&
    a.lift.every((v) => v === 0) && a.gamma.every((v) => v === 0) && a.gain.every((v) => v === 0)
  );
}

/** Full pipeline: colour + vignette + unsharp mask. Returns a new ImageData. */
export function processImage(src: ImageData, a: Adj, lut?: Cube | null): ImageData {
  const { width: w, height: h } = src;
  const out = new ImageData(w, h);
  const s = src.data;
  const d = out.data;
  const o: V3 = [0, 0, 0];
  const cx = w / 2, cy = h / 2;
  const maxR = Math.sqrt(cx * cx + cy * cy);
  const vig = a.vignette / 100;
  // Fast path: precompute 8-bit lookup when only per-channel-independent ops (no lut/sat/mono/lift mix)
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      gradePixel(s[i] / 255, s[i + 1] / 255, s[i + 2] / 255, a, o, lut);
      let k = 1;
      if (vig > 0) {
        const dx = x - cx, dy = y - cy;
        const rr = Math.sqrt(dx * dx + dy * dy) / maxR;
        k = 1 - vig * Math.pow(Math.max(0, rr - 0.35) / 0.65, 2) * 1.2;
        if (k < 0) k = 0;
      }
      d[i] = o[0] * k * 255;
      d[i + 1] = o[1] * k * 255;
      d[i + 2] = o[2] * k * 255;
      d[i + 3] = s[i + 3];
    }
  }
  if (a.sharpen > 0) sharpen(out, a.sharpen / 100);
  return out;
}

function sharpen(img: ImageData, amount: number) {
  const { width: w, height: h, data } = img;
  const copy = new Uint8ClampedArray(data);
  const k = amount * 1.2;
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const i = (y * w + x) * 4;
      for (let c = 0; c < 3; c++) {
        const n = copy[i + c - 4] + copy[i + c + 4] + copy[i + c - w * 4] + copy[i + c + w * 4];
        data[i + c] = copy[i + c] + k * (4 * copy[i + c] - n) * 0.5;
      }
    }
  }
}

export function histogram(img: ImageData): { r: Uint32Array; g: Uint32Array; b: Uint32Array; l: Uint32Array } {
  const r = new Uint32Array(256), g = new Uint32Array(256), b = new Uint32Array(256), l = new Uint32Array(256);
  const d = img.data;
  const step = Math.max(1, Math.floor(d.length / 4 / 200000)) * 4;
  for (let i = 0; i < d.length; i += step) {
    r[d[i]]++; g[d[i + 1]]++; b[d[i + 2]]++;
    l[Math.round(0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2])]++;
  }
  return { r, g, b, l };
}

export interface Geometry {
  rotate: 0 | 90 | 180 | 270;
  flipH: boolean;
  flipV: boolean;
  aspect: number | null; // w/h centre crop, null = none
}

/** Render source image with geometry applied, scaled so longest side <= maxDim (never upscaled unless exact target). */
export function renderGeometry(
  img: CanvasImageSource & { width: number; height: number },
  g: Geometry,
  maxDim: number,
): HTMLCanvasElement {
  const swap = g.rotate === 90 || g.rotate === 270;
  // crop is defined on the rotated frame; compute in rotated space
  const rw = swap ? img.height : img.width, rh = swap ? img.width : img.height;
  let tw = rw, th = rh, tx = 0, ty = 0;
  if (g.aspect) {
    if (rw / rh > g.aspect) { tw = Math.round(rh * g.aspect); tx = Math.round((rw - tw) / 2); }
    else { th = Math.round(rw / g.aspect); ty = Math.round((rh - th) / 2); }
  }
  const scale = Math.min(1, maxDim / Math.max(tw, th));
  const ow = Math.max(1, Math.round(tw * scale)), oh = Math.max(1, Math.round(th * scale));
  const c = document.createElement("canvas");
  c.width = ow; c.height = oh;
  const x = c.getContext("2d", { willReadFrequently: true })!;
  x.imageSmoothingQuality = "high";
  x.save();
  x.scale(scale, scale);
  x.translate(-tx, -ty);
  x.translate(rw / 2, rh / 2);
  x.rotate((g.rotate * Math.PI) / 180);
  x.scale(g.flipH ? -1 : 1, g.flipV ? -1 : 1);
  x.drawImage(img, -img.width / 2, -img.height / 2);
  x.restore();
  return c;
}
