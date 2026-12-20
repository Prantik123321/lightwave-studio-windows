import { useEffect, useMemo, useRef, useState } from "react";
import { Download, Eye, FlipHorizontal, FlipVertical, ImagePlus, RotateCcw, RotateCw, Undo2, Redo2, FileDown, Wand2, Droplets } from "lucide-react";
import { Btn, DropZone, PageHeader, Section, Slider, Switch, Spinner } from "../components/ui";
import { NEUTRAL, PRESETS, gradePixel, histogram, isNeutral, mergeAdj, processImage, renderGeometry, type Adj, type Geometry, type V3 } from "../lib/imageEngine";
import { buildCubeText } from "../lib/cube";
import { getCube, lutStore } from "../lib/lutStore";
import { canvasToBlob, downloadBlob, loadImage, yieldUI } from "../lib/util";
import { notify } from "../lib/toast";
import { logActivity } from "../lib/activity";
import { play } from "../lib/sound";

const GEO0: Geometry = { rotate: 0, flipH: false, flipV: false, aspect: null };
const ASPECTS: [string, number | null][] = [["Free", null], ["1:1", 1], ["4:3", 4 / 3], ["3:2", 3 / 2], ["16:9", 16 / 9], ["9:16", 9 / 16]];
const SIZES: [string, number][] = [["Original", 100000], ["4K (3840)", 3840], ["2K (2560)", 2560], ["Full HD (1920)", 1920], ["HD (1280)", 1280]];

type Key = "exposure" | "contrast" | "highlights" | "shadows" | "saturation" | "vibrance" | "temperature" | "tint" | "vignette" | "sharpen";

export function ImageWorkbench({ mode }: { mode: "photo" | "grade" }) {
  const [img, setImg] = useState<HTMLImageElement | null>(null);
  const [fileName, setFileName] = useState("image");
  const [adj, setAdj] = useState<Adj>(NEUTRAL);
  const [geo, setGeo] = useState<Geometry>(GEO0);
  const [lutId, setLutId] = useState<string | null>(null);
  const [compare, setCompare] = useState(false);
  const [src, setSrc] = useState<ImageData | null>(null);
  const [fmt, setFmt] = useState("image/jpeg");
  const [quality, setQuality] = useState(92);
  const [maxDim, setMaxDim] = useState(100000);
  const [busy, setBusy] = useState(false);
  const [info, setInfo] = useState("");
  const view = useRef<HTMLCanvasElement>(null);
  const hist = useRef<HTMLCanvasElement>(null);
  const { luts } = lutStore.use();
  const lut = useMemo(() => getCube(lutId), [lutId, luts]);
  const history = useRef<Adj[]>([]);
  const redoHistory = useRef<Adj[]>([]);
  const cloneAdj = (a: Adj): Adj => ({ ...a, lift: [...a.lift] as V3, gamma: [...a.gamma] as V3, gain: [...a.gain] as V3 });

  const set = (k: Key) => (v: number) => setAdj((a) => ({ ...a, [k]: v }));
  const setV3 = (k: "lift" | "gamma" | "gain", i: number) => (v: number) =>
    setAdj((a) => { const n = [...a[k]] as V3; n[i] = v; return { ...a, [k]: n }; });
  const commit = () => {
    history.current.push(cloneAdj(adj));
    if (history.current.length > 100) history.current.shift();
    redoHistory.current = [];
  };

  async function open(files: File[]) {
    try {
      const i = await loadImage(files[0]);
      setImg(i); setFileName(files[0].name.replace(/\.[^.]+$/, "")); setAdj(NEUTRAL); setGeo(GEO0); setLutId(null); history.current = []; redoHistory.current = [];
      setInfo(`${i.naturalWidth} × ${i.naturalHeight}px`);
      logActivity(mode === "photo" ? "Photo Editor" : "Color Grading", "open image");
    } catch (e) { notify("error", "Could not open image", (e as Error).message); }
  }

  useEffect(() => {
    if (!img) return;
    const c = renderGeometry(img, geo, 1400);
    setSrc(c.getContext("2d")!.getImageData(0, 0, c.width, c.height));
  }, [img, geo]);

  useEffect(() => {
    if (!src || !view.current) return;
    const id = requestAnimationFrame(() => {
      const c = view.current!;
      c.width = src.width; c.height = src.height;
      const out = compare || (isNeutral(adj, lut) ) ? src : processImage(src, adj, lut);
      c.getContext("2d")!.putImageData(out, 0, 0);
      drawHist(hist.current, out);
    });
    return () => cancelAnimationFrame(id);
  }, [src, adj, lut, compare]);

  async function exportImage() {
    if (!img) return;
    setBusy(true);
    await yieldUI();
    try {
      const c = renderGeometry(img, geo, maxDim);
      const ctx = c.getContext("2d", { willReadFrequently: true })!;
      const data = ctx.getImageData(0, 0, c.width, c.height);
      await yieldUI();
      ctx.putImageData(isNeutral(adj, lut) ? data : processImage(data, adj, lut), 0, 0);
      const blob = await canvasToBlob(c, fmt, quality / 100);
      const ext = fmt === "image/png" ? "png" : fmt === "image/webp" ? "webp" : "jpg";
      downloadBlob(blob, `${fileName}-lightwave.${ext}`);
      play("export");
      notify("success", "Export complete", `${c.width}×${c.height} ${ext.toUpperCase()} · ${(blob.size / 1048576).toFixed(2)} MB`);
      logActivity(mode === "photo" ? "Photo Editor" : "Color Grading", "export");
    } catch (e) { notify("error", "Export failed", (e as Error).message); }
    setBusy(false);
  }

  async function exportLut() {
    setBusy(true);
    await yieldUI();
    const o: V3 = [0, 0, 0];
    const text = buildCubeText(`LightWave ${fileName}`, 33, (r, g, b) => { gradePixel(r, g, b, adj, o, lut); return [o[0], o[1], o[2]]; });
    downloadBlob(new Blob([text], { type: "text/plain" }), `${fileName}-grade.cube`);
    play("export");
    notify("success", ".cube LUT exported", "33³ lattice — usable in DaVinci Resolve, Premiere, Photoshop…");
    setBusy(false);
  }

  const reset = () => { commit(); setAdj(NEUTRAL); setLutId(null); };
  const undo = () => {
    const previous = history.current.pop();
    if (!previous) return;
    redoHistory.current.push(cloneAdj(adj));
    setAdj(previous);
  };
  const redo = () => {
    const next = redoHistory.current.pop();
    if (!next) return;
    history.current.push(cloneAdj(adj));
    setAdj(next);
  };

  function autoEnhance() {
    if (!src) return;
    const bins = new Uint32Array(256);
    const data = src.data;
    const stride = Math.max(1, Math.floor((data.length / 4) / 100000));
    let total = 0, sum = 0;
    for (let px = 0; px < data.length / 4; px += stride) {
      const i = px * 4;
      const y = Math.max(0, Math.min(255, Math.round(0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2])));
      bins[y]++; total++; sum += y;
    }
    const percentile = (q: number) => {
      const target = total * q;
      let acc = 0;
      for (let i = 0; i < 256; i++) { acc += bins[i]; if (acc >= target) return i; }
      return 255;
    };
    const low = percentile(0.02) / 255, high = percentile(0.98) / 255;
    const mean = sum / Math.max(1, total) / 255;
    const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
    const exposure = clamp(Math.log2(0.48 / Math.max(0.06, mean)), -1.25, 1.25);
    const contrast = clamp((0.78 - (high - low)) * 58, -12, 24);
    const shadows = clamp((0.22 - low) * 95, -8, 24);
    const highlights = clamp((high - 0.88) * -65, -18, 8);
    commit();
    setAdj((a) => ({ ...a, exposure, contrast, shadows, highlights, vibrance: Math.max(a.vibrance, 10) }));
    notify("success", "Auto Enhance applied", "Exposure, contrast, shadows and vibrance were balanced from the image histogram.");
  }

  function autoWhiteBalance() {
    if (!src) return;
    const data = src.data;
    const stride = Math.max(1, Math.floor((data.length / 4) / 100000));
    let r = 0, g = 0, b = 0, count = 0;
    for (let px = 0; px < data.length / 4; px += stride) {
      const i = px * 4, alpha = data[i + 3] / 255;
      if (alpha < 0.1) continue;
      r += data[i] * alpha; g += data[i + 1] * alpha; b += data[i + 2] * alpha; count += alpha;
    }
    if (!count) return;
    r /= count; g /= count; b /= count;
    const avg = Math.max(1, (r + g + b) / 3);
    const temperature = Math.max(-35, Math.min(35, ((b - r) / avg) * 90));
    const tint = Math.max(-25, Math.min(25, ((g - (r + b) / 2) / avg) * 90));
    commit();
    setAdj((a) => ({ ...a, temperature, tint }));
    notify("success", "Auto White Balance applied", "Neutralized the average colour cast. Fine-tune Temperature and Tint if needed.");
  }

  const rot = (d: 90 | -90) => setGeo((g) => ({ ...g, rotate: ((g.rotate + (d === 90 ? 90 : 270)) % 360) as Geometry["rotate"] }));

  return (
    <div className="flex h-full flex-col">
      <PageHeader
        title={mode === "photo" ? "Photo Editor" : "Advanced Color Grading"}
        subtitle={mode === "photo"
          ? "Non-destructive tonal and colour editing with real pixel processing. Exports at full resolution."
          : "Lift / Gamma / Gain, temperature, tint and 3D LUTs. Bake your grade into a .cube LUT file."}
        badge={info || undefined}
        actions={img && (
          <>
            <Btn onClick={undo} disabled={history.current.length === 0} title="Undo adjustment"><Undo2 size={15} /> Undo</Btn>
            <Btn onClick={redo} disabled={redoHistory.current.length === 0} title="Redo adjustment"><Redo2 size={15} /> Redo</Btn>
            {mode === "photo" && <Btn onClick={autoEnhance}><Wand2 size={15} /> Auto Enhance</Btn>}
            <Btn onClick={autoWhiteBalance}><Droplets size={15} /> Auto WB</Btn>
            <Btn onClick={reset}><RotateCcw size={15} /> Reset</Btn>
            <Btn primary onClick={exportImage} disabled={busy}>{busy ? <Spinner size={15} /> : <Download size={15} />} Export</Btn>
          </>
        )}
      />
      {!img ? (
        <div className="grid flex-1 place-items-center">
          <div className="w-full max-w-xl"><DropZone accept="image/*" onFiles={open} icon={<ImagePlus size={34} />} label="Drop a photo here or click to open (JPEG, PNG, WebP, AVIF, BMP, GIF)" /></div>
        </div>
      ) : (
        <div className="flex min-h-0 flex-1 gap-4">
          <div className="lw-panel relative flex min-w-0 flex-1 flex-col overflow-hidden">
            <div className="lw-stage flex min-h-0 flex-1 items-center justify-center p-4">
              <canvas ref={view} className="max-h-full max-w-full rounded-md object-contain shadow-2xl" />
            </div>
            <div className="flex items-center justify-between gap-3 border-t border-[var(--lw-border)] px-3 py-2">
              <button
                className="lw-btn lw-btn-sm" onMouseDown={() => setCompare(true)} onMouseUp={() => setCompare(false)}
                onMouseLeave={() => setCompare(false)} onTouchStart={() => setCompare(true)} onTouchEnd={() => setCompare(false)}
              ><Eye size={14} /> Hold to compare</button>
              <div className="lw-muted truncate text-xs">{fileName} · preview {src?.width}×{src?.height}</div>
              <Btn sm onClick={() => setImg(null)}><ImagePlus size={14} /> Open another</Btn>
            </div>
          </div>

          <div className="lw-panel a-side flex w-[300px] shrink-0 flex-col overflow-y-auto"
            onPointerDownCapture={(e) => {
              const target = e.target as HTMLInputElement;
              if (target instanceof HTMLInputElement && target.type === "range") commit();
            }}>
            <div className="border-b border-[var(--lw-border)] p-3"><canvas ref={hist} width={256} height={72} className="h-[72px] w-full rounded-md bg-black/30" /></div>

            {mode === "photo" && (
              <Section title="Presets">
                <div className="grid grid-cols-2 gap-1.5">
                  {PRESETS.map((p) => (
                    <Btn key={p.name} sm onClick={() => { commit(); setAdj(mergeAdj(p.adj)); }}>{p.name}</Btn>
                  ))}
                </div>
              </Section>
            )}

            {mode === "grade" && (
              <>
                <Section title="Lift · Shadows">
                  <Slider label="Red" value={adj.lift[0]} onChange={setV3("lift", 0)} accent="#f87171" />
                  <Slider label="Green" value={adj.lift[1]} onChange={setV3("lift", 1)} accent="#4ade80" />
                  <Slider label="Blue" value={adj.lift[2]} onChange={setV3("lift", 2)} accent="#60a5fa" />
                </Section>
                <Section title="Gamma · Midtones">
                  <Slider label="Red" value={adj.gamma[0]} onChange={setV3("gamma", 0)} accent="#f87171" />
                  <Slider label="Green" value={adj.gamma[1]} onChange={setV3("gamma", 1)} accent="#4ade80" />
                  <Slider label="Blue" value={adj.gamma[2]} onChange={setV3("gamma", 2)} accent="#60a5fa" />
                </Section>
                <Section title="Gain · Highlights">
                  <Slider label="Red" value={adj.gain[0]} onChange={setV3("gain", 0)} accent="#f87171" />
                  <Slider label="Green" value={adj.gain[1]} onChange={setV3("gain", 1)} accent="#4ade80" />
                  <Slider label="Blue" value={adj.gain[2]} onChange={setV3("gain", 2)} accent="#60a5fa" />
                </Section>
              </>
            )}

            <Section title="Light">
              <Slider label="Exposure (EV)" value={adj.exposure} min={-3} max={3} step={0.05} onChange={set("exposure")} />
              <Slider label="Contrast" value={adj.contrast} onChange={set("contrast")} />
              <Slider label="Highlights" value={adj.highlights} onChange={set("highlights")} />
              <Slider label="Shadows" value={adj.shadows} onChange={set("shadows")} />
            </Section>
            <Section title="Colour">
              <Slider label="Temperature" value={adj.temperature} onChange={set("temperature")} />
              <Slider label="Tint" value={adj.tint} onChange={set("tint")} />
              <Slider label="Saturation" value={adj.saturation} onChange={set("saturation")} />
              <Slider label="Vibrance" value={adj.vibrance} onChange={set("vibrance")} />
              <Switch label="Black & white" checked={adj.mono} onChange={(v) => { commit(); setAdj((a) => ({ ...a, mono: v })); }} />
            </Section>

            {mode === "grade" && (
              <Section title="3D LUT">
                <select className="lw-input" value={lutId ?? ""} onChange={(e) => setLutId(e.target.value || null)}>
                  <option value="">None</option>
                  {luts.map((l) => <option key={l.id} value={l.id}>{l.name} ({l.size}³)</option>)}
                </select>
                {luts.length === 0 && <div className="lw-muted text-xs">Import .cube files in the LUT Manager.</div>}
                {lutId && <Slider label="LUT intensity" min={0} max={100} value={adj.lutIntensity} onChange={(v) => setAdj((a) => ({ ...a, lutIntensity: v }))} unit="%" />}
                <Btn onClick={exportLut} disabled={busy} className="w-full"><FileDown size={15} /> Export grade as .cube LUT</Btn>
              </Section>
            )}

            <Section title="Effects">
              <Slider label="Vignette" min={0} max={100} value={adj.vignette} onChange={set("vignette")} />
              <Slider label="Sharpen" min={0} max={100} value={adj.sharpen} onChange={set("sharpen")} />
            </Section>

            {mode === "photo" && (
              <Section title="Geometry">
                <div className="flex flex-wrap gap-1.5">
                  <Btn sm onClick={() => rot(-90)}><RotateCcw size={14} /></Btn>
                  <Btn sm onClick={() => rot(90)}><RotateCw size={14} /></Btn>
                  <Btn sm on={geo.flipH} onClick={() => setGeo((g) => ({ ...g, flipH: !g.flipH }))}><FlipHorizontal size={14} /></Btn>
                  <Btn sm on={geo.flipV} onClick={() => setGeo((g) => ({ ...g, flipV: !g.flipV }))}><FlipVertical size={14} /></Btn>
                </div>
                <div className="lw-label">Crop ratio (centre)</div>
                <div className="flex flex-wrap gap-1.5">
                  {ASPECTS.map(([n, v]) => <Btn key={n} sm on={geo.aspect === v} onClick={() => setGeo((g) => ({ ...g, aspect: v }))}>{n}</Btn>)}
                </div>
              </Section>
            )}

            <Section title="Export">
              <select className="lw-input" value={fmt} onChange={(e) => setFmt(e.target.value)}>
                <option value="image/jpeg">JPEG</option><option value="image/png">PNG (lossless)</option><option value="image/webp">WebP</option>
              </select>
              {fmt !== "image/png" && <Slider label="Quality" min={40} max={100} value={quality} onChange={setQuality} unit="%" />}
              <select className="lw-input" value={maxDim} onChange={(e) => setMaxDim(parseInt(e.target.value, 10))}>
                {SIZES.map(([n, v]) => <option key={n} value={v}>Fit within {n}</option>)}
              </select>
              <div className="lw-muted text-[11px]">Images are never upscaled. Processing runs at full source resolution.</div>
            </Section>
          </div>
        </div>
      )}
    </div>
  );
}

function drawHist(c: HTMLCanvasElement | null, img: ImageData) {
  if (!c) return;
  const x = c.getContext("2d")!;
  const h = histogram(img);
  x.clearRect(0, 0, c.width, c.height);
  const max = Math.max(1, ...Array.from(h.l).map((v, i) => (i > 1 && i < 254 ? v : 0)));
  x.globalCompositeOperation = "lighter";
  const draw = (arr: Uint32Array, col: string) => {
    x.fillStyle = col;
    for (let i = 0; i < 256; i++) {
      const v = Math.min(1, arr[i] / max) * c.height;
      x.fillRect(i, c.height - v, 1, v);
    }
  };
  draw(h.r, "rgba(248,113,113,.55)"); draw(h.g, "rgba(74,222,128,.55)"); draw(h.b, "rgba(96,165,250,.55)");
  x.globalCompositeOperation = "source-over";
}
