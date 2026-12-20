/** Adobe/Resolve .cube 3D LUT parsing, sampling and generation. */
export interface Cube {
  title: string;
  size: number;
  data: Float32Array; // r fastest, then g, then b
}

export function parseCube(text: string, fallbackName = "LUT"): Cube {
  let size = 0;
  let title = fallbackName;
  const vals: number[] = [];
  let dmin = [0, 0, 0], dmax = [1, 1, 1];
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith("#")) continue;
    if (line.startsWith("TITLE")) title = line.replace(/^TITLE\s*/, "").replace(/"/g, "") || fallbackName;
    else if (line.startsWith("LUT_3D_SIZE")) size = parseInt(line.split(/\s+/)[1], 10);
    else if (line.startsWith("LUT_1D_SIZE")) throw new Error("1D LUTs are not supported (use a 3D .cube)");
    else if (line.startsWith("DOMAIN_MIN")) dmin = line.split(/\s+/).slice(1).map(Number);
    else if (line.startsWith("DOMAIN_MAX")) dmax = line.split(/\s+/).slice(1).map(Number);
    else if (/^[-+\d.]/.test(line)) {
      const p = line.split(/\s+/).map(Number);
      if (p.length >= 3 && p.every((n) => !isNaN(n))) vals.push(p[0], p[1], p[2]);
    }
  }
  if (!size || size < 2) throw new Error("Missing LUT_3D_SIZE");
  if (vals.length !== size * size * size * 3) throw new Error(`Expected ${size ** 3} entries, found ${vals.length / 3}`);
  const data = new Float32Array(vals.length);
  for (let i = 0; i < vals.length; i++) {
    const c = i % 3;
    data[i] = (vals[i] - dmin[c]) / (dmax[c] - dmin[c] || 1);
  }
  return { title, size, data };
}

export function sampleCube(c: Cube, r: number, g: number, b: number): [number, number, number] {
  const n = c.size - 1;
  const fr = r * n, fg = g * n, fb = b * n;
  const r0 = Math.min(n - 1, Math.floor(fr)), g0 = Math.min(n - 1, Math.floor(fg)), b0 = Math.min(n - 1, Math.floor(fb));
  const dr = fr - r0, dg = fg - g0, db = fb - b0;
  const s = c.size;
  const d = c.data;
  const idx = (ri: number, gi: number, bi: number) => ((bi * s + gi) * s + ri) * 3;
  const out: [number, number, number] = [0, 0, 0];
  for (let ch = 0; ch < 3; ch++) {
    const c000 = d[idx(r0, g0, b0) + ch], c100 = d[idx(r0 + 1, g0, b0) + ch];
    const c010 = d[idx(r0, g0 + 1, b0) + ch], c110 = d[idx(r0 + 1, g0 + 1, b0) + ch];
    const c001 = d[idx(r0, g0, b0 + 1) + ch], c101 = d[idx(r0 + 1, g0, b0 + 1) + ch];
    const c011 = d[idx(r0, g0 + 1, b0 + 1) + ch], c111 = d[idx(r0 + 1, g0 + 1, b0 + 1) + ch];
    const c00 = c000 + (c100 - c000) * dr, c10 = c010 + (c110 - c010) * dr;
    const c01 = c001 + (c101 - c001) * dr, c11 = c011 + (c111 - c011) * dr;
    const c0 = c00 + (c10 - c00) * dg, c1 = c01 + (c11 - c01) * dg;
    out[ch] = c0 + (c1 - c0) * db;
  }
  return out;
}

export function buildCubeText(title: string, size: number, fn: (r: number, g: number, b: number) => [number, number, number]): string {
  const lines = [`# Created by LightWave Studio`, `TITLE "${title}"`, `LUT_3D_SIZE ${size}`, `DOMAIN_MIN 0.0 0.0 0.0`, `DOMAIN_MAX 1.0 1.0 1.0`, ""];
  const n = size - 1;
  for (let b = 0; b < size; b++)
    for (let g = 0; g < size; g++)
      for (let r = 0; r < size; r++) {
        const o = fn(r / n, g / n, b / n);
        lines.push(`${o[0].toFixed(6)} ${o[1].toFixed(6)} ${o[2].toFixed(6)}`);
      }
  return lines.join("\n");
}
