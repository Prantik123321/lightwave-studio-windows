import { useCallback, useEffect, useRef, useState } from "react";
import { Brush, Copy, Download, Eraser, Eye, EyeOff, FolderOpen, ImagePlus, Pipette, Plus, Redo2, Save, Trash2, Undo2, ArrowUp, ArrowDown } from "lucide-react";
import { Btn, PageHeader, Slider, Section } from "../components/ui";
import { canvasToBlob, downloadBlob, loadImage, rgbToHex, uid } from "../lib/util";
import { notify } from "../lib/toast";
import { play } from "../lib/sound";
import { logActivity } from "../lib/activity";

interface Layer { id: string; name: string; visible: boolean; opacity: number }
type BrushKind = "soft" | "hard" | "pencil" | "marker" | "spray";
type Tool = "brush" | "eraser" | "picker";

const BRUSHES: { id: BrushKind; name: string; hardness: number; flow: number; size: number }[] = [
  { id: "soft", name: "Soft round", hardness: 0.25, flow: 0.6, size: 40 },
  { id: "hard", name: "Hard round", hardness: 1, flow: 1, size: 24 },
  { id: "pencil", name: "Pencil", hardness: 0.9, flow: 0.85, size: 4 },
  { id: "marker", name: "Marker", hardness: 0.85, flow: 0.3, size: 30 },
  { id: "spray", name: "Spray", hardness: 0, flow: 0.5, size: 60 },
];
const SIZES = [[1280, 720], [1600, 1000], [1920, 1080], [1024, 1024], [3840, 2160]] as const;
const SWATCHES = ["#000000", "#ffffff", "#ef4444", "#f97316", "#facc15", "#22c55e", "#14b8a6", "#3b82f6", "#8b5cf6", "#ec4899", "#78350f", "#94a3b8"];

export default function Painting() {
  const [doc, setDoc] = useState<{ w: number; h: number }>({ w: 1600, h: 1000 });
  const [layers, setLayers] = useState<Layer[]>([{ id: "bg", name: "Background", visible: true, opacity: 1 }]);
  const [active, setActive] = useState("bg");
  const [tool, setTool] = useState<Tool>("brush");
  const [brush, setBrush] = useState<BrushKind>("soft");
  const [size, setSize] = useState(40);
  const [hardness, setHardness] = useState(0.25);
  const [flow, setFlow] = useState(0.6);
  const [color, setColor] = useState("#5eead4");
  const [zoom, setZoom] = useState(0.5);
  const [, setTick] = useState(0);

  const canvases = useRef(new Map<string, HTMLCanvasElement>());
  const pending = useRef(new Map<string, string>());
  const stage = useRef<HTMLDivElement>(null);
  const holder = useRef<HTMLDivElement>(null);
  const undoStack = useRef<{ id: string; data: ImageData }[]>([]);
  const redoStack = useRef<{ id: string; data: ImageData }[]>([]);
  const stamps = useRef(new Map<string, HTMLCanvasElement>());
  const drawing = useRef<{ last: { x: number; y: number }; carry: number } | null>(null);

  const setRef = useCallback((id: string, el: HTMLCanvasElement | null) => {
    if (!el) { canvases.current.delete(id); return; }
    if (canvases.current.get(id) === el) return;
    canvases.current.set(id, el);
    const url = pending.current.get(id);
    const ctx = el.getContext("2d")!;
    if (url) {
      pending.current.delete(id);
      const im = new Image();
      im.onload = () => ctx.drawImage(im, 0, 0);
      im.src = url;
    } else if (id === "bg" && !el.dataset.init) {
      el.dataset.init = "1";
      ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, el.width, el.height);
    }
  }, []);

  const fit = useCallback(() => {
    const h = holder.current;
    if (!h) return;
    setZoom(Math.max(0.1, Math.min((h.clientWidth - 40) / doc.w, (h.clientHeight - 40) / doc.h, 1)));
  }, [doc]);
  useEffect(() => { fit(); window.addEventListener("resize", fit); return () => window.removeEventListener("resize", fit); }, [fit]);

  const activeCanvas = () => canvases.current.get(active) ?? null;

  function selectBrush(b: (typeof BRUSHES)[number]) {
    setBrush(b.id); setHardness(b.hardness); setFlow(b.flow); setSize(b.size); setTool("brush");
  }

  function stamp(sz: number): HTMLCanvasElement {
    const key = `${sz}|${color}|${hardness.toFixed(2)}`;
    let s = stamps.current.get(key);
    if (s) return s;
    if (stamps.current.size > 60) stamps.current.clear();
    s = document.createElement("canvas");
    s.width = s.height = Math.max(1, Math.ceil(sz));
    const x = s.getContext("2d")!;
    const r = s.width / 2;
    const g = x.createRadialGradient(r, r, 0, r, r, r);
    const inner = Math.min(0.98, hardness);
    g.addColorStop(0, color); g.addColorStop(inner, color);
    const [cr, cg, cb] = [parseInt(color.slice(1, 3), 16), parseInt(color.slice(3, 5), 16), parseInt(color.slice(5, 7), 16)];
    g.addColorStop(1, `rgba(${cr},${cg},${cb},0)`);
    x.fillStyle = g; x.beginPath(); x.arc(r, r, r, 0, 6.2832); x.fill();
    stamps.current.set(key, s);
    return s;
  }

  function dab(ctx: CanvasRenderingContext2D, x: number, y: number, pressure: number) {
    const sz = Math.max(1, size * (brush === "pencil" ? 1 : 0.35 + 0.65 * pressure));
    ctx.globalAlpha = Math.min(1, flow * (brush === "marker" ? 1 : 0.5 + 0.5 * pressure));
    if (brush === "spray" && tool === "brush") {
      ctx.fillStyle = color;
      const n = Math.round(sz * 0.7);
      for (let i = 0; i < n; i++) {
        const a = Math.random() * 6.2832, d = Math.sqrt(Math.random()) * sz / 2;
        ctx.globalAlpha = flow * (0.3 + Math.random() * 0.5);
        ctx.fillRect(x + Math.cos(a) * d, y + Math.sin(a) * d, 1.6, 1.6);
      }
    } else {
      const s = tool === "eraser" ? stampEraser(sz) : stamp(Math.round(sz));
      ctx.drawImage(s, x - s.width / 2, y - s.height / 2);
    }
    ctx.globalAlpha = 1;
  }
  function stampEraser(sz: number) {
    const old = color;
    // eraser uses opaque black stamp with destination-out
    const key = `E|${Math.round(sz)}|${hardness.toFixed(2)}`;
    let s = stamps.current.get(key);
    if (!s) {
      s = document.createElement("canvas"); s.width = s.height = Math.max(1, Math.round(sz));
      const x = s.getContext("2d")!, r = s.width / 2;
      const g = x.createRadialGradient(r, r, 0, r, r, r);
      g.addColorStop(0, "#000"); g.addColorStop(Math.min(0.98, hardness), "#000"); g.addColorStop(1, "rgba(0,0,0,0)");
      x.fillStyle = g; x.beginPath(); x.arc(r, r, r, 0, 6.2832); x.fill();
      stamps.current.set(key, s);
    }
    void old;
    return s;
  }

  const pt = (e: React.PointerEvent) => {
    const r = stage.current!.getBoundingClientRect();
    return { x: ((e.clientX - r.left) / r.width) * doc.w, y: ((e.clientY - r.top) / r.height) * doc.h };
  };
  const pressureOf = (e: React.PointerEvent) => (e.pointerType === "pen" ? Math.max(0.05, e.pressure) : 1);

  function pushUndo(id: string) {
    const c = canvases.current.get(id);
    if (!c) return;
    undoStack.current.push({ id, data: c.getContext("2d")!.getImageData(0, 0, c.width, c.height) });
    if (undoStack.current.length > 15) undoStack.current.shift();
    redoStack.current = [];
  }

  function onDown(e: React.PointerEvent) {
    if (e.button !== 0) return;
    const p = pt(e);
    if (tool === "picker") { pick(p.x, p.y); return; }
    const c = activeCanvas();
    const layer = layers.find((l) => l.id === active);
    if (!c || !layer) return;
    if (!layer.visible) { notify("warning", "Layer is hidden", "Show the layer to paint on it."); return; }
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    pushUndo(active);
    const ctx = c.getContext("2d")!;
    ctx.globalCompositeOperation = tool === "eraser" ? "destination-out" : "source-over";
    dab(ctx, p.x, p.y, pressureOf(e));
    drawing.current = { last: p, carry: 0 };
    setTick((t) => t + 1);
  }

  function onMove(e: React.PointerEvent) {
    const d = drawing.current;
    const c = activeCanvas();
    if (!d || !c) return;
    const ctx = c.getContext("2d")!;
    const p = pt(e);
    const dist = Math.hypot(p.x - d.last.x, p.y - d.last.y);
    const spacing = Math.max(1, size * (brush === "pencil" ? 0.15 : 0.12));
    let pos = d.carry;
    const pr = pressureOf(e);
    while (pos <= dist) {
      const t = dist === 0 ? 0 : pos / dist;
      dab(ctx, d.last.x + (p.x - d.last.x) * t, d.last.y + (p.y - d.last.y) * t, pr);
      pos += spacing;
    }
    d.carry = pos - dist;
    d.last = p;
  }

  function onUp() {
    if (!drawing.current) return;
    drawing.current = null;
    const c = activeCanvas();
    if (c) c.getContext("2d")!.globalCompositeOperation = "source-over";
    setTick((t) => t + 1);
  }

  function flatten(bg?: string): HTMLCanvasElement {
    const out = document.createElement("canvas");
    out.width = doc.w; out.height = doc.h;
    const x = out.getContext("2d")!;
    if (bg) { x.fillStyle = bg; x.fillRect(0, 0, doc.w, doc.h); }
    for (const l of layers) {
      const c = canvases.current.get(l.id);
      if (!c || !l.visible) continue;
      x.globalAlpha = l.opacity;
      x.drawImage(c, 0, 0);
    }
    x.globalAlpha = 1;
    return out;
  }

  function pick(x: number, y: number) {
    const f = flatten().getContext("2d")!.getImageData(Math.floor(x), Math.floor(y), 1, 1).data;
    setColor(rgbToHex(f[0], f[1], f[2])); setTool("brush");
  }

  function undo() {
    const s = undoStack.current.pop();
    if (!s) return;
    const c = canvases.current.get(s.id);
    if (!c) return;
    const ctx = c.getContext("2d")!;
    redoStack.current.push({ id: s.id, data: ctx.getImageData(0, 0, c.width, c.height) });
    ctx.putImageData(s.data, 0, 0);
    setTick((t) => t + 1);
  }
  function redo() {
    const s = redoStack.current.pop();
    if (!s) return;
    const c = canvases.current.get(s.id);
    if (!c) return;
    const ctx = c.getContext("2d")!;
    undoStack.current.push({ id: s.id, data: ctx.getImageData(0, 0, c.width, c.height) });
    ctx.putImageData(s.data, 0, 0);
    setTick((t) => t + 1);
  }

  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.tagName === "INPUT") return;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") { e.preventDefault(); e.shiftKey ? redo() : undo(); }
      else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "y") { e.preventDefault(); redo(); }
      else if (e.key === "[") setSize((s) => Math.max(1, s - 4));
      else if (e.key === "]") setSize((s) => Math.min(300, s + 4));
      else if (e.key === "b") setTool("brush");
      else if (e.key === "e") setTool("eraser");
      else if (e.key === "i") setTool("picker");
    };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  });

  function addLayer() {
    const id = uid();
    setLayers((l) => [...l, { id, name: `Layer ${l.length}`, visible: true, opacity: 1 }]);
    setActive(id);
  }
  function delLayer(id: string) {
    if (layers.length === 1) { notify("warning", "A document needs at least one layer"); return; }
    const rest = layers.filter((l) => l.id !== id);
    setLayers(rest);
    if (active === id) setActive(rest[rest.length - 1].id);
    undoStack.current = undoStack.current.filter((u) => u.id !== id);
  }
  function dupLayer(id: string) {
    const src = canvases.current.get(id);
    if (!src) return;
    const nid = uid();
    pending.current.set(nid, src.toDataURL());
    const l = layers.find((x) => x.id === id)!;
    const idx = layers.findIndex((x) => x.id === id);
    const copy = [...layers];
    copy.splice(idx + 1, 0, { ...l, id: nid, name: `${l.name} copy` });
    setLayers(copy); setActive(nid);
  }
  function move(id: string, dir: 1 | -1) {
    const i = layers.findIndex((l) => l.id === id), j = i + dir;
    if (j < 0 || j >= layers.length) return;
    const c = [...layers]; [c[i], c[j]] = [c[j], c[i]]; setLayers(c);
  }
  const patch = (id: string, p: Partial<Layer>) => setLayers((ls) => ls.map((l) => (l.id === id ? { ...l, ...p } : l)));

  function newDoc(w: number, h: number) {
    if (!confirm("Create a new document? Unsaved work will be lost.")) return;
    canvases.current.clear(); undoStack.current = []; redoStack.current = [];
    setDoc({ w, h }); setLayers([{ id: "bg2" + uid(), name: "Background", visible: true, opacity: 1 }]);
    setActive("");
  }
  // keep active valid after new doc
  useEffect(() => { if (!layers.find((l) => l.id === active)) setActive(layers[layers.length - 1].id); }, [layers, active]);
  // background fill for re-created documents
  const bgId = layers[0]?.id;
  useEffect(() => {
    const c = bgId ? canvases.current.get(bgId) : null;
    if (c && !c.dataset.init && !pending.current.has(bgId)) { c.dataset.init = "1"; const x = c.getContext("2d")!; x.fillStyle = "#fff"; x.fillRect(0, 0, c.width, c.height); }
  }, [bgId, doc]);

  async function importImage(file: File) {
    try {
      if (!file.type.startsWith("image/")) throw new Error("Choose an image file.");
      const image = await loadImage(file);
      const scale = Math.min(doc.w / image.naturalWidth, doc.h / image.naturalHeight, 1);
      const w = Math.max(1, Math.round(image.naturalWidth * scale));
      const h = Math.max(1, Math.round(image.naturalHeight * scale));
      const temp = document.createElement("canvas");
      temp.width = doc.w; temp.height = doc.h;
      const ctx = temp.getContext("2d");
      if (!ctx) throw new Error("Could not create an image canvas.");
      ctx.drawImage(image, Math.round((doc.w - w) / 2), Math.round((doc.h - h) / 2), w, h);
      if (image.src.startsWith("blob:")) URL.revokeObjectURL(image.src);
      const id = uid();
      pending.current.set(id, temp.toDataURL("image/png"));
      setLayers((ls) => [...ls, { id, name: file.name.replace(/\\.[^.]+$/, "") || "Imported image", visible: true, opacity: 1 }]);
      setActive(id);
      play("import");
      notify("success", "Image added as a new layer", `${w}×${h} px — original document size preserved.`);
      logActivity("Painting Studio", "import image layer");
    } catch (e) {
      notify("error", "Could not import image", (e as Error).message);
    }
  }

  async function exportPng(transparentBg: boolean) {
    const blob = await canvasToBlob(flatten(transparentBg ? undefined : "#ffffff"), "image/png");
    downloadBlob(blob, "lightwave-painting.png");
    play("export"); notify("success", "PNG exported", `${doc.w}×${doc.h}`);
    logActivity("Painting Studio", "export png");
  }
  function saveProject() {
    const data = { v: 1, doc, layers: layers.map((l) => ({ ...l, png: canvases.current.get(l.id)?.toDataURL("image/png") })) };
    downloadBlob(new Blob([JSON.stringify(data)], { type: "application/json" }), "painting.lwpaint");
    notify("success", "Project saved", "painting.lwpaint (layers preserved)");
    logActivity("Painting Studio", "save project");
  }
  async function openProject(f: File) {
    try {
      const d = JSON.parse(await f.text());
      canvases.current.clear(); undoStack.current = []; redoStack.current = [];
      const ls: Layer[] = d.layers.map((l: Layer & { png: string }) => { pending.current.set(l.id, l.png); return { id: l.id, name: l.name, visible: l.visible, opacity: l.opacity }; });
      setDoc(d.doc); setLayers(ls); setActive(ls[ls.length - 1].id);
      play("import");
    } catch { notify("error", "Not a valid .lwpaint file"); }
  }

  return (
    <div className="flex h-full flex-col">
      <PageHeader
        title="Painting Studio" subtitle="Layered digital painting with pressure-sensitive brushes (pen/tablet supported), undo history and project files."
        actions={<>
          <Btn onClick={undo}><Undo2 size={15} /></Btn><Btn onClick={redo}><Redo2 size={15} /></Btn>
          <label className="lw-btn cursor-pointer"><FolderOpen size={15} /> Open<input hidden type="file" accept=".lwpaint" onChange={(e) => e.target.files?.[0] && void openProject(e.target.files[0])} /></label>
          <label className="lw-btn cursor-pointer"><ImagePlus size={15} /> Import image<input hidden type="file" accept="image/*" onChange={(e) => { const file = e.target.files?.[0]; if (file) void importImage(file); e.currentTarget.value = ""; }} /></label>
          <Btn onClick={saveProject}><Save size={15} /> Save</Btn>
          <Btn primary onClick={() => exportPng(false)}><Download size={15} /> Export PNG</Btn>
        </>}
      />
      <div className="flex min-h-0 flex-1 gap-4">
        <div className="lw-panel flex w-[240px] shrink-0 flex-col overflow-y-auto">
          <Section title="Tools">
            <div className="grid grid-cols-3 gap-1.5">
              <Btn on={tool === "brush"} onClick={() => setTool("brush")} title="Brush (B)"><Brush size={15} /></Btn>
              <Btn on={tool === "eraser"} onClick={() => setTool("eraser")} title="Eraser (E)"><Eraser size={15} /></Btn>
              <Btn on={tool === "picker"} onClick={() => setTool("picker")} title="Eyedropper (I)"><Pipette size={15} /></Btn>
            </div>
          </Section>
          <Section title="Brush">
            <div className="grid grid-cols-2 gap-1.5">{BRUSHES.map((b) => <Btn key={b.id} sm on={brush === b.id} onClick={() => selectBrush(b)}>{b.name}</Btn>)}</div>
            <Slider label="Size" min={1} max={300} value={size} onChange={setSize} unit="px" />
            <Slider label="Hardness" min={0} max={1} step={0.05} value={hardness} onChange={setHardness} />
            <Slider label="Opacity / flow" min={0.05} max={1} step={0.05} value={flow} onChange={setFlow} />
          </Section>
          <Section title="Colour">
            <div className="flex items-center gap-2"><input type="color" value={color} onChange={(e) => setColor(e.target.value)} /><input className="lw-input" value={color} onChange={(e) => /^#[0-9a-f]{6}$/i.test(e.target.value) && setColor(e.target.value)} /></div>
            <div className="grid grid-cols-6 gap-1.5">{SWATCHES.map((s) => <button key={s} aria-label={s} onClick={() => setColor(s)} className="aspect-square rounded-md border border-[var(--lw-border)] transition hover:scale-110" style={{ background: s }} />)}</div>
          </Section>
          <Section title="Document">
            <div className="flex flex-wrap gap-1.5">{SIZES.map(([w, h]) => <Btn key={w + "x" + h} sm on={doc.w === w && doc.h === h} onClick={() => newDoc(w, h)}>{w}×{h}</Btn>)}</div>
            <Btn sm className="w-full" onClick={() => exportPng(true)}>Export PNG (transparent)</Btn>
          </Section>
        </div>

        <div ref={holder} className="lw-panel lw-stage relative min-w-0 flex-1 overflow-auto">
          <div className="grid min-h-full min-w-full place-items-center p-5">
            <div
              ref={stage}
              className="relative shrink-0 bg-transparent shadow-2xl"
              style={{ width: doc.w * zoom, height: doc.h * zoom, cursor: tool === "picker" ? "copy" : "crosshair", touchAction: "none" }}
              onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp}
            >
              <div className="absolute inset-0 lw-checker" />
              {layers.map((l) => (
                <canvas
                  key={l.id} ref={(el) => setRef(l.id, el)} width={doc.w} height={doc.h}
                  className="pointer-events-none absolute inset-0 h-full w-full"
                  style={{ opacity: l.opacity, display: l.visible ? "block" : "none" }}
                />
              ))}
            </div>
          </div>
          <div className="lw-panel-flat absolute bottom-3 left-3 flex items-center gap-2 px-3 py-1.5 text-xs">
            <button className="px-1" onClick={() => setZoom((z) => Math.max(0.1, z - 0.1))}>−</button>
            <span className="w-10 text-center tabular-nums">{Math.round(zoom * 100)}%</span>
            <button className="px-1" onClick={() => setZoom((z) => Math.min(3, z + 0.1))}>+</button>
            <button className="lw-muted px-1 hover:underline" onClick={fit}>Fit</button>
          </div>
        </div>

        <div className="lw-panel flex w-[240px] shrink-0 flex-col overflow-y-auto">
          <Section title="Layers" right={<Btn sm onClick={addLayer}><Plus size={13} /></Btn>}>
            <ul className="space-y-1">
              {[...layers].reverse().map((l) => (
                <li key={l.id}>
                  <div className={`lw-nav !px-2 ${active === l.id ? "active" : ""}`} onClick={() => setActive(l.id)} role="button" tabIndex={0}>
                    <button onClick={(e) => { e.stopPropagation(); patch(l.id, { visible: !l.visible }); }} aria-label="Toggle visibility">{l.visible ? <Eye size={15} /> : <EyeOff size={15} />}</button>
                    <input className="min-w-0 flex-1 bg-transparent text-[var(--lw-text)] outline-none" value={l.name} onChange={(e) => patch(l.id, { name: e.target.value })} />
                  </div>
                </li>
              ))}
            </ul>
            {layers.find((l) => l.id === active) && (
              <>
                <Slider label="Layer opacity" min={0} max={1} step={0.05} value={layers.find((l) => l.id === active)!.opacity} onChange={(v) => patch(active, { opacity: v })} />
                <div className="flex gap-1.5">
                  <Btn sm onClick={() => move(active, 1)} title="Move up"><ArrowUp size={13} /></Btn>
                  <Btn sm onClick={() => move(active, -1)} title="Move down"><ArrowDown size={13} /></Btn>
                  <Btn sm onClick={() => dupLayer(active)} title="Duplicate"><Copy size={13} /></Btn>
                  <Btn sm danger onClick={() => delLayer(active)} title="Delete"><Trash2 size={13} /></Btn>
                </div>
                <Btn sm className="w-full" onClick={() => { const c = activeCanvas(); if (c) { pushUndo(active); c.getContext("2d")!.clearRect(0, 0, c.width, c.height); } }}>Clear layer</Btn>
              </>
            )}
          </Section>
          <div className="lw-muted p-4 text-[11px] leading-relaxed">Shortcuts: B brush · E eraser · I eyedropper · [ ] size · Ctrl+Z / Ctrl+Y undo / redo.</div>
        </div>
      </div>
    </div>
  );
}
