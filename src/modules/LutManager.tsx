import { useEffect, useMemo, useRef, useState } from "react";
import { Download, Layers, Plus, Trash2 } from "lucide-react";
import { Btn, DropZone, Empty, PageHeader } from "../components/ui";
import { addLut, getCube, lutStore, removeLut } from "../lib/lutStore";
import { buildCubeText } from "../lib/cube";
import { NEUTRAL, PRESETS, gradePixel, mergeAdj, processImage, type V3 } from "../lib/imageEngine";
import { downloadBlob, formatBytes, loadImage } from "../lib/util";
import { notify } from "../lib/toast";
import { logActivity } from "../lib/activity";

function drawChart(w: number, h: number): ImageData {
  const c = document.createElement("canvas");
  c.width = w; c.height = h;
  const x = c.getContext("2d")!;
  const hue = x.createLinearGradient(0, 0, w, 0);
  for (let i = 0; i <= 12; i++) hue.addColorStop(i / 12, `hsl(${(i / 12) * 360},85%,52%)`);
  x.fillStyle = hue; x.fillRect(0, 0, w, h * 0.5);
  const fade = x.createLinearGradient(0, 0, 0, h * 0.5);
  fade.addColorStop(0, "rgba(255,255,255,.55)"); fade.addColorStop(0.5, "rgba(255,255,255,0)"); fade.addColorStop(1, "rgba(0,0,0,.45)");
  x.fillStyle = fade; x.fillRect(0, 0, w, h * 0.5);
  const gray = x.createLinearGradient(0, 0, w, 0);
  gray.addColorStop(0, "#000"); gray.addColorStop(1, "#fff");
  x.fillStyle = gray; x.fillRect(0, h * 0.5, w, h * 0.18);
  const skins = ["#f6d5c0", "#e8b898", "#c68e6a", "#8d5a3b", "#5a3825", "#3a2418", "#7b9e5a", "#4c7bb8", "#d46a6a", "#e6c84a"];
  skins.forEach((s, i) => { x.fillStyle = s; x.fillRect((i * w) / skins.length, h * 0.68, w / skins.length, h * 0.32); });
  return x.getImageData(0, 0, w, h);
}

export default function LutManager() {
  const { luts } = lutStore.use();
  const [sel, setSel] = useState<string | null>(null);
  const [custom, setCustom] = useState<ImageData | null>(null);
  const ref = useRef<HTMLCanvasElement>(null);
  const chart = useMemo(() => drawChart(480, 270), []);
  const selected = luts.find((l) => l.id === sel) ?? null;

  useEffect(() => {
    const c = ref.current;
    if (!c) return;
    const base = custom ?? chart;
    c.width = base.width; c.height = base.height;
    const cube = getCube(sel);
    c.getContext("2d")!.putImageData(cube ? processImage(base, NEUTRAL, cube) : base, 0, 0);
  }, [sel, custom, chart, luts]);

  async function importFiles(files: File[]) {
    let ok = 0;
    for (const f of files) {
      try {
        const l = addLut(f.name.replace(/\.cube$/i, ""), await f.text());
        setSel(l.id); ok++;
      } catch (e) { notify("error", `${f.name}`, (e as Error).message); }
    }
    if (ok) { notify("success", `Imported ${ok} LUT${ok > 1 ? "s" : ""}`); logActivity("LUT Manager", "import"); }
  }

  function addBuiltin(name: string, partial: Parameters<typeof mergeAdj>[0]) {
    const a = mergeAdj(partial);
    const o: V3 = [0, 0, 0];
    const text = buildCubeText(`LightWave ${name}`, 33, (r, g, b) => { gradePixel(r, g, b, a, o); return [o[0], o[1], o[2]]; });
    try { const l = addLut(`LightWave ${name}`, text); setSel(l.id); notify("success", "Built-in LUT generated", `${name} (33³)`); }
    catch (e) { notify("error", "Could not save LUT", (e as Error).message); }
  }

  async function loadPreview(files: File[]) {
    const img = await loadImage(files[0]);
    const s = Math.min(1, 640 / img.naturalWidth);
    const c = document.createElement("canvas");
    c.width = Math.round(img.naturalWidth * s); c.height = Math.round(img.naturalHeight * s);
    c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
    setCustom(c.getContext("2d")!.getImageData(0, 0, c.width, c.height));
  }

  return (
    <div>
      <PageHeader title="LUT Manager" subtitle="Import, preview, generate and export 3D .cube LUTs. LUTs are stored locally and available in Advanced Color Grading." />
      <div className="grid gap-4 lg:grid-cols-[340px_1fr]">
        <div className="space-y-4">
          <div className="lw-panel p-4">
            <DropZone compact multiple accept=".cube" onFiles={importFiles} label="Import .cube LUT files" />
          </div>
          <div className="lw-panel p-4">
            <div className="lw-label mb-2">Generate built-in LUT</div>
            <div className="flex flex-wrap gap-1.5">
              {PRESETS.filter((p) => p.name !== "Original").map((p) => <Btn key={p.name} sm onClick={() => addBuiltin(p.name, p.adj)}><Plus size={12} /> {p.name}</Btn>)}
            </div>
          </div>
          <div className="lw-panel p-2">
            {luts.length === 0 ? <Empty icon={<Layers size={30} />} title="No LUTs yet" body="Import a .cube file or generate a built-in look." /> : (
              <ul className="space-y-1">
                {luts.map((l) => (
                  <li key={l.id}>
                    <div className={`lw-nav ${sel === l.id ? "active" : ""}`} onClick={() => setSel(l.id)} role="button" tabIndex={0}>
                      <Layers size={16} />
                      <span className="min-w-0 flex-1"><span className="block truncate text-[var(--lw-text)]">{l.name}</span><span className="text-[11px]">{l.size}³ · {formatBytes(l.text.length)}</span></span>
                      <button title="Export" className="p-1 hover:text-[var(--lw-accent)]" onClick={(e) => { e.stopPropagation(); downloadBlob(new Blob([l.text]), `${l.name}.cube`); }}><Download size={14} /></button>
                      <button title="Delete" className="p-1 hover:text-rose-400" onClick={(e) => { e.stopPropagation(); removeLut(l.id); if (sel === l.id) setSel(null); }}><Trash2 size={14} /></button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
        <div className="lw-panel p-4">
          <div className="mb-3 flex items-center justify-between">
            <div><div className="font-medium">{selected ? selected.name : "No LUT applied"}</div><div className="lw-muted text-xs">{custom ? "Your image" : "Built-in test chart"} · trilinear interpolation</div></div>
            <div className="flex gap-2">
              {custom && <Btn sm onClick={() => setCustom(null)}>Use test chart</Btn>}
              <label className="lw-btn lw-btn-sm cursor-pointer">Preview on my image<input hidden type="file" accept="image/*" onChange={(e) => e.target.files?.[0] && void loadPreview([e.target.files[0]])} /></label>
            </div>
          </div>
          <canvas ref={ref} className="w-full rounded-lg" />
        </div>
      </div>
    </div>
  );
}
