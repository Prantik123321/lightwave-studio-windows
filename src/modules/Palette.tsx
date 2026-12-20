import { useState } from "react";
import { Copy, Download, Shuffle } from "lucide-react";
import { Btn, DropZone, Field, PageHeader } from "../components/ui";
import { downloadBlob, hex2, loadImage, rgbToHex } from "../lib/util";
import { notify } from "../lib/toast";
import { hexToRgb } from "../lib/theme";
import { logActivity } from "../lib/activity";

function hslToHex(h: number, s: number, l: number) {
  h = ((h % 360) + 360) % 360; s /= 100; l /= 100;
  const k = (n: number) => (n + h / 30) % 12;
  const a = s * Math.min(l, 1 - l);
  const f = (n: number) => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  return "#" + [f(0), f(8), f(4)].map((v) => hex2(v * 255)).join("");
}
function hexToHsl(hex: string): [number, number, number] {
  const [r, g, b] = hexToRgb(hex).map((v) => v / 255);
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2;
  const d = mx - mn;
  if (!d) return [0, 0, l * 100];
  const s = d / (1 - Math.abs(2 * l - 1));
  const h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h * 60, s * 100, l * 100];
}

const HARMONIES: Record<string, (h: number) => number[]> = {
  Complementary: (h) => [h, h + 180],
  Analogous: (h) => [h - 30, h, h + 30],
  Triadic: (h) => [h, h + 120, h + 240],
  "Split complementary": (h) => [h, h + 150, h + 210],
  Tetradic: (h) => [h, h + 90, h + 180, h + 270],
  Monochromatic: (h) => [h, h, h, h, h],
};

/** Median-cut quantisation on a downscaled copy of the image. */
function medianCut(data: Uint8ClampedArray, n: number): string[] {
  const px: number[][] = [];
  for (let i = 0; i < data.length; i += 4) if (data[i + 3] > 200) px.push([data[i], data[i + 1], data[i + 2]]);
  let boxes: number[][][] = [px];
  while (boxes.length < n) {
    boxes.sort((a, b) => b.length - a.length);
    const box = boxes.shift()!;
    if (box.length < 2) { boxes.push(box); break; }
    const ranges = [0, 1, 2].map((c) => { let lo = 255, hi = 0; for (const p of box) { if (p[c] < lo) lo = p[c]; if (p[c] > hi) hi = p[c]; } return hi - lo; });
    const ch = ranges.indexOf(Math.max(...ranges));
    box.sort((a, b) => a[ch] - b[ch]);
    const mid = box.length >> 1;
    boxes.push(box.slice(0, mid), box.slice(mid));
  }
  return boxes.filter((b) => b.length).sort((a, b) => b.length - a.length).map((b) => {
    const s = [0, 0, 0];
    for (const p of b) { s[0] += p[0]; s[1] += p[1]; s[2] += p[2]; }
    return rgbToHex(s[0] / b.length, s[1] / b.length, s[2] / b.length);
  });
}

export default function Palette() {
  const [base, setBase] = useState("#5eead4");
  const [harmony, setHarmony] = useState("Triadic");
  const [colors, setColors] = useState<string[]>([]);
  const [fromImg, setFromImg] = useState<string | null>(null);
  const [count, setCount] = useState(6);

  const [h, s, l] = hexToHsl(base);
  const scheme = harmony === "Monochromatic"
    ? [l - 30, l - 15, l, l + 15, l + 30].map((ll) => hslToHex(h, s, Math.max(6, Math.min(94, ll))))
    : HARMONIES[harmony](h).map((hh) => hslToHex(hh, s, l));
  const shown = fromImg ? colors : scheme;

  async function fromFile(f: File[]) {
    const img = await loadImage(f[0]);
    const c = document.createElement("canvas");
    const sc = Math.min(1, 200 / Math.max(img.naturalWidth, img.naturalHeight));
    c.width = Math.round(img.naturalWidth * sc); c.height = Math.round(img.naturalHeight * sc);
    const x = c.getContext("2d")!;
    x.drawImage(img, 0, 0, c.width, c.height);
    setFromImg(img.src);
    setColors(medianCut(x.getImageData(0, 0, c.width, c.height).data, count));
    logActivity("Palette Generator", "extract from image");
  }
  const copy = (t: string) => { void navigator.clipboard.writeText(t); notify("info", "Copied", t); };
  const random = () => { setFromImg(null); setBase(hslToHex(Math.random() * 360, 55 + Math.random() * 35, 45 + Math.random() * 15)); };
  const css = `:root {\n${shown.map((c, i) => `  --color-${i + 1}: ${c};`).join("\n")}\n}`;

  return (
    <div>
      <PageHeader title="Color Palette Generator" subtitle="Build harmonious palettes from a colour, or extract the dominant colours from any image (median-cut)."
        actions={<>
          <Btn onClick={() => copy(css)}><Copy size={15} /> Copy CSS</Btn>
          <Btn onClick={() => downloadBlob(new Blob([JSON.stringify(shown, null, 2)]), "palette.json")}><Download size={15} /> JSON</Btn>
        </>} />
      <div className="grid gap-4 lg:grid-cols-[320px_1fr]">
        <div className="lw-panel space-y-4 p-4">
          <Field label="Base colour">
            <div className="flex items-center gap-2"><input type="color" value={base} onChange={(e) => { setFromImg(null); setBase(e.target.value); }} /><input className="lw-input" value={base} onChange={(e) => /^#[0-9a-f]{6}$/i.test(e.target.value) && (setFromImg(null), setBase(e.target.value))} /><Btn onClick={random} title="Random"><Shuffle size={15} /></Btn></div>
          </Field>
          <Field label="Harmony">
            <select className="lw-input" value={harmony} onChange={(e) => { setFromImg(null); setHarmony(e.target.value); }}>{Object.keys(HARMONIES).map((k) => <option key={k}>{k}</option>)}</select>
          </Field>
          <div className="border-t border-[var(--lw-border)] pt-4">
            <Field label={`Extract from image (${count} colours)`}>
              <input type="range" className="lw-range mb-3" min={3} max={12} value={count} style={{ ["--p" as string]: `${((count - 3) / 9) * 100}%` }} onChange={(e) => setCount(+e.target.value)} />
            </Field>
            <DropZone compact accept="image/*" onFiles={fromFile} label="Drop an image" />
            {fromImg && <img src={fromImg} alt="" className="mt-3 max-h-40 w-full rounded-lg object-cover" />}
          </div>
        </div>
        <div className="space-y-4">
          <div className="lw-panel flex h-56 overflow-hidden !rounded-2xl">
            {shown.map((c) => (
              <button key={c} onClick={() => copy(c)} className="group relative flex-1 transition-[flex] duration-300 hover:flex-[1.4]" style={{ background: c }}>
                <span className="absolute inset-x-0 bottom-3 text-center text-xs font-semibold opacity-0 transition group-hover:opacity-100" style={{ color: hexToHsl(c)[2] > 55 ? "#000" : "#fff" }}>{c.toUpperCase()}</span>
              </button>
            ))}
          </div>
          <div className="lw-panel grid gap-2 p-4 sm:grid-cols-2">
            {shown.map((c) => {
              const [r, g, b] = hexToRgb(c); const [hh, ss, ll] = hexToHsl(c);
              return (
                <div key={c} className="flex items-center gap-3 rounded-lg border border-[var(--lw-border)] p-2">
                  <span className="h-10 w-10 rounded-md" style={{ background: c }} />
                  <div className="min-w-0 flex-1 text-xs"><div className="font-mono text-sm">{c.toUpperCase()}</div><div className="lw-muted">rgb({r}, {g}, {b}) · hsl({Math.round(hh)}, {Math.round(ss)}%, {Math.round(ll)}%)</div></div>
                  <button className="lw-btn lw-btn-sm" onClick={() => copy(c)}><Copy size={12} /></button>
                </div>
              );
            })}
          </div>
          <pre className="lw-panel overflow-auto p-4 font-mono text-xs">{css}</pre>
        </div>
      </div>
    </div>
  );
}
