import { useRef, useState } from "react";
import { Camera, ClipboardCopy, Crop, Download, MonitorUp } from "lucide-react";
import { Btn, Field, PageHeader, Spinner } from "../components/ui";
import { canvasToBlob, downloadBlob } from "../lib/util";
import { notify } from "../lib/toast";
import { play } from "../lib/sound";
import { logActivity } from "../lib/activity";

export default function Screenshot() {
  const [shot, setShot] = useState<HTMLCanvasElement | null>(null);
  const [delay, setDelay] = useState(3);
  const [count, setCount] = useState<number | null>(null);
  const [sel, setSel] = useState<{ x: number; y: number; w: number; h: number } | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const start = useRef<{ x: number; y: number } | null>(null);
  const preview = useRef<HTMLCanvasElement>(null);

  async function capture() {
    if (!navigator.mediaDevices?.getDisplayMedia) { notify("error", "Screen capture is not supported in this browser"); return; }
    try {
      const stream = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: false });
      for (let i = delay; i > 0; i--) { setCount(i); await new Promise((r) => setTimeout(r, 1000)); }
      setCount(null);
      const v = document.createElement("video");
      v.srcObject = stream; v.muted = true;
      await v.play();
      await new Promise((r) => setTimeout(r, 250));
      const c = document.createElement("canvas");
      c.width = v.videoWidth; c.height = v.videoHeight;
      c.getContext("2d")!.drawImage(v, 0, 0);
      stream.getTracks().forEach((t) => t.stop());
      setShot(c); setSel(null);
      play("success"); logActivity("Screenshot Tool", "capture");
    } catch (e) {
      setCount(null);
      if ((e as Error).name !== "NotAllowedError") notify("error", "Capture failed", (e as Error).message);
    }
  }

  const rel = (e: React.PointerEvent) => {
    const r = box.current!.getBoundingClientRect();
    return { x: Math.max(0, Math.min(r.width, e.clientX - r.left)), y: Math.max(0, Math.min(r.height, e.clientY - r.top)) };
  };
  const onDown = (e: React.PointerEvent) => { (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId); start.current = rel(e); setSel(null); };
  const onMove = (e: React.PointerEvent) => {
    if (!start.current) return;
    const p = rel(e), s = start.current;
    setSel({ x: Math.min(s.x, p.x), y: Math.min(s.y, p.y), w: Math.abs(p.x - s.x), h: Math.abs(p.y - s.y) });
  };
  const onUp = () => { start.current = null; };

  function output(): HTMLCanvasElement | null {
    if (!shot) return null;
    if (!sel || sel.w < 4 || sel.h < 4 || !preview.current) return shot;
    const k = shot.width / preview.current.clientWidth;
    const c = document.createElement("canvas");
    c.width = Math.round(sel.w * k); c.height = Math.round(sel.h * k);
    c.getContext("2d")!.drawImage(shot, sel.x * k, sel.y * k, sel.w * k, sel.h * k, 0, 0, c.width, c.height);
    return c;
  }
  async function save() {
    const c = output(); if (!c) return;
    downloadBlob(await canvasToBlob(c, "image/png"), `screenshot-${Date.now()}.png`); play("export");
  }
  async function copy() {
    const c = output(); if (!c) return;
    try { await navigator.clipboard.write([new ClipboardItem({ "image/png": await canvasToBlob(c, "image/png") })]); notify("success", "Copied to clipboard"); }
    catch { notify("error", "Clipboard access was denied"); }
  }

  return (
    <div>
      <PageHeader title="Screenshot Tool" subtitle="Capture a screen, window or tab, optionally crop a region, then save or copy. Uses the system screen-capture picker."
        actions={<>
          {shot && <><Btn onClick={copy}><ClipboardCopy size={15} /> Copy</Btn><Btn onClick={save}><Download size={15} /> Save PNG</Btn></>}
          <Btn primary onClick={capture} disabled={count !== null}>{count !== null ? <Spinner size={15} /> : <Camera size={15} />} {count !== null ? `Capturing in ${count}…` : "Capture"}</Btn>
        </>} />
      <div className="grid gap-4 lg:grid-cols-[1fr_260px]">
        <div className="lw-panel lw-stage grid min-h-[360px] place-items-center p-4">
          {!shot ? (
            <div className="flex flex-col items-center gap-3 text-center"><MonitorUp size={38} className="text-[var(--lw-accent)]" /><div>Press <b>Capture</b> and pick a screen or window.</div></div>
          ) : (
            <div ref={box} className="relative inline-block max-w-full select-none" onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} style={{ cursor: "crosshair", touchAction: "none" }}>
              <canvas
                ref={(el) => { (preview as React.MutableRefObject<HTMLCanvasElement | null>).current = el; if (el && shot && el.width !== shot.width) { el.width = shot.width; el.height = shot.height; el.getContext("2d")!.drawImage(shot, 0, 0); } }}
                className="block max-h-[65vh] max-w-full rounded-md" />
              {sel && <div className="pointer-events-none absolute border-2 border-[var(--lw-accent)] bg-[rgba(var(--lw-accent-rgb),.12)]" style={{ left: sel.x, top: sel.y, width: sel.w, height: sel.h, boxShadow: "0 0 0 9999px rgba(0,0,0,.45)" }} />}
            </div>
          )}
        </div>
        <div className="lw-panel space-y-4 p-4">
          <Field label="Delay before capture"><select className="lw-input" value={delay} onChange={(e) => setDelay(+e.target.value)}>{[0, 1, 3, 5, 10].map((d) => <option key={d} value={d}>{d} s</option>)}</select></Field>
          <div className="lw-muted flex items-start gap-2 text-xs"><Crop size={14} className="mt-0.5 shrink-0" /> Drag over the preview to select a region. Save/Copy will use the selection, or the whole capture if nothing is selected.</div>
        </div>
      </div>
    </div>
  );
}
