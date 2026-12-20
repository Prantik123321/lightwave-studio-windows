import { useState } from "react";
import { Download, FileImage, Play, Trash2 } from "lucide-react";
import { zipSync } from "fflate";
import { Btn, DropZone, Empty, Field, PageHeader, Progress, Slider, Switch } from "../components/ui";
import { NEUTRAL, processImage } from "../lib/imageEngine";
import { canvasToBlob, downloadBlob, formatBytes, loadImage, yieldUI } from "../lib/util";
import { notify } from "../lib/toast";
import { play } from "../lib/sound";
import { logActivity } from "../lib/activity";

interface Item { file: File; out?: { name: string; blob: Blob }; error?: string }

export default function Converter({ batch }: { batch?: boolean }) {
  const [items, setItems] = useState<Item[]>([]);
  const [fmt, setFmt] = useState("image/webp");
  const [quality, setQuality] = useState(88);
  const [resize, setResize] = useState(false);
  const [maxDim, setMaxDim] = useState(1920);
  const [gray, setGray] = useState(false);
  const [watermark, setWatermark] = useState("");
  const [prefix, setPrefix] = useState("");
  const [suffix, setSuffix] = useState("-lw");
  const [progress, setProgress] = useState(0);
  const [running, setRunning] = useState(false);

  const ext = fmt === "image/png" ? "png" : fmt === "image/webp" ? "webp" : "jpg";
  const add = (f: File[]) => setItems((p) => [...p, ...f.filter((x) => x.type.startsWith("image/")).map((file) => ({ file }))]);

  async function run() {
    setRunning(true); setProgress(0);
    const next: Item[] = [];
    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      try {
        await yieldUI();
        const img = await loadImage(it.file);
        let w = img.naturalWidth, h = img.naturalHeight;
        if (batch && resize) { const s = Math.min(1, maxDim / Math.max(w, h)); w = Math.round(w * s); h = Math.round(h * s); }
        const c = document.createElement("canvas");
        c.width = w; c.height = h;
        const x = c.getContext("2d", { willReadFrequently: true })!;
        x.imageSmoothingQuality = "high";
        if (fmt === "image/jpeg") { x.fillStyle = "#fff"; x.fillRect(0, 0, w, h); }
        x.drawImage(img, 0, 0, w, h);
        URL.revokeObjectURL(img.src);
        if (batch && gray) x.putImageData(processImage(x.getImageData(0, 0, w, h), { ...NEUTRAL, mono: true }), 0, 0);
        if (batch && watermark) {
          const fs = Math.max(14, Math.round(Math.min(w, h) / 28));
          x.font = `600 ${fs}px Segoe UI, sans-serif`; x.textAlign = "right"; x.textBaseline = "bottom";
          x.fillStyle = "rgba(0,0,0,.45)"; x.fillText(watermark, w - fs + 2, h - fs * 0.6 + 2);
          x.fillStyle = "rgba(255,255,255,.85)"; x.fillText(watermark, w - fs, h - fs * 0.6);
        }
        const blob = await canvasToBlob(c, fmt, quality / 100);
        const base = it.file.name.replace(/\.[^.]+$/, "");
        next.push({ file: it.file, out: { name: `${batch ? prefix : ""}${base}${batch ? suffix : ""}.${ext}`, blob } });
      } catch (e) {
        next.push({ file: it.file, error: (e as Error).message });
      }
      setProgress(((i + 1) / items.length) * 100);
    }
    setItems(next);
    setRunning(false);
    const ok = next.filter((n) => n.out).length;
    play("export");
    notify(ok === next.length ? "success" : "warning", `Processed ${ok}/${next.length} images`, ok ? "Download them individually or as a ZIP." : undefined);
    logActivity(batch ? "Batch Processor" : "Image Converter", `process ${ok} images`);
  }

  async function downloadZip() {
    const files: Record<string, Uint8Array> = {};
    const used = new Set<string>();
    for (const it of items) {
      if (!it.out) continue;
      let n = it.out.name, k = 1;
      while (used.has(n)) n = it.out.name.replace(/(\.[^.]+)$/, `-${k++}$1`);
      used.add(n);
      files[n] = new Uint8Array(await it.out.blob.arrayBuffer());
    }
    downloadBlob(new Blob([zipSync(files, { level: 0 }) as BlobPart], { type: "application/zip" }), "lightwave-batch.zip");
    play("export");
  }

  const done = items.some((i) => i.out);
  return (
    <div>
      <PageHeader
        title={batch ? "Batch Image Processor" : "Image Converter"}
        subtitle={batch ? "Resize, convert, grayscale and watermark many images at once, then export as ZIP." : "Convert images between PNG, JPEG and WebP with quality control. Everything runs locally."}
      />
      <div className="grid gap-4 lg:grid-cols-[1fr_320px]">
        <div className="space-y-4">
          <div className="lw-panel p-4"><DropZone multiple accept="image/*" onFiles={add} compact label="Drop images here or click to add" /></div>
          <div className="lw-panel overflow-hidden">
            {items.length === 0 ? <Empty icon={<FileImage size={30} />} title="No images yet" body="Add one or more images to begin." /> : (
              <ul className="divide-y divide-[var(--lw-border)]">
                {items.map((it, i) => (
                  <li key={i} className="a-fade flex items-center gap-3 px-4 py-2.5 text-sm">
                    <FileImage size={16} className="text-[var(--lw-accent)]" />
                    <span className="min-w-0 flex-1 truncate">{it.file.name}</span>
                    <span className="lw-muted text-xs">{formatBytes(it.file.size)}</span>
                    {it.out && <>
                      <span className="lw-chip lw-chip-accent">→ {formatBytes(it.out.blob.size)}</span>
                      <button className="lw-btn lw-btn-sm" onClick={() => downloadBlob(it.out!.blob, it.out!.name)}><Download size={13} /></button>
                    </>}
                    {it.error && <span className="text-xs text-rose-400">{it.error}</span>}
                    <button className="lw-muted hover:text-rose-400" onClick={() => setItems((p) => p.filter((_, j) => j !== i))}><Trash2 size={14} /></button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
        <div className="lw-panel space-y-4 p-4">
          <Field label="Output format">
            <select className="lw-input" value={fmt} onChange={(e) => setFmt(e.target.value)}>
              <option value="image/webp">WebP</option><option value="image/jpeg">JPEG</option><option value="image/png">PNG</option>
            </select>
          </Field>
          {fmt !== "image/png" && <Slider label="Quality" min={30} max={100} value={quality} onChange={setQuality} unit="%" />}
          {batch && (
            <>
              <Switch label="Resize" checked={resize} onChange={setResize} />
              {resize && <Slider label="Longest side" min={256} max={7680} step={16} value={maxDim} onChange={setMaxDim} unit="px" />}
              <Switch label="Convert to grayscale" checked={gray} onChange={setGray} />
              <Field label="Text watermark"><input className="lw-input" value={watermark} onChange={(e) => setWatermark(e.target.value)} placeholder="© Your name" /></Field>
              <div className="grid grid-cols-2 gap-2">
                <Field label="Name prefix"><input className="lw-input" value={prefix} onChange={(e) => setPrefix(e.target.value)} /></Field>
                <Field label="Name suffix"><input className="lw-input" value={suffix} onChange={(e) => setSuffix(e.target.value)} /></Field>
              </div>
            </>
          )}
          {running && <Progress value={progress} />}
          <Btn primary className="w-full" disabled={!items.length || running} onClick={run}><Play size={15} /> {running ? "Processing…" : `Process ${items.length || ""} image${items.length === 1 ? "" : "s"}`}</Btn>
          {done && <Btn className="w-full" onClick={downloadZip}><Download size={15} /> Download all as ZIP</Btn>}
        </div>
      </div>
    </div>
  );
}
