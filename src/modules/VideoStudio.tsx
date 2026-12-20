import { useEffect, useRef, useState } from "react";
import { Download, Film, Pause, Play, Scissors, Video } from "lucide-react";
import { Btn, DropZone, Field, PageHeader, Progress, Section, Slider, Spinner } from "../components/ui";
import { canvasToBlob, downloadBlob } from "../lib/util";
import { notify } from "../lib/toast";
import { play } from "../lib/sound";
import { logActivity } from "../lib/activity";

interface G { brightness: number; contrast: number; saturation: number; hue: number; sepia: number; blur: number }
const G0: G = { brightness: 100, contrast: 100, saturation: 100, hue: 0, sepia: 0, blur: 0 };
const LOOKS: [string, Partial<G>][] = [
  ["Neutral", {}], ["Vivid", { contrast: 115, saturation: 130 }], ["Warm", { sepia: 25, saturation: 110, hue: -8 }],
  ["Cool", { hue: 12, saturation: 95, brightness: 98 }], ["Faded", { contrast: 85, saturation: 70, brightness: 108 }], ["Mono", { saturation: 0, contrast: 120 }],
];
const fmt = (t: number) => `${Math.floor(t / 60)}:${(t % 60).toFixed(1).padStart(4, "0")}`;

export default function VideoStudio({ grading }: { grading?: boolean }) {
  const [url, setUrl] = useState<string | null>(null);
  const [name, setName] = useState("video");
  const [dur, setDur] = useState(0);
  const [trim, setTrim] = useState<[number, number]>([0, 0]);
  const [t, setT] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [g, setG] = useState<G>(G0);
  const [speed, setSpeed] = useState(1);
  const [volume, setVolume] = useState(1);
  const [muted, setMuted] = useState(false);
  const [title, setTitle] = useState("");
  const [fade, setFade] = useState(0.5);
  const [res, setRes] = useState(0);
  const [exporting, setExporting] = useState(false);
  const [prog, setProg] = useState(0);
  const video = useRef<HTMLVideoElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const state = useRef({ g, title, fade, trim, speed, exporting: false });
  const lastUiUpdate = useRef(0);
  state.current = { g, title, fade, trim, speed, exporting };

  const filter = (x: G) => `brightness(${x.brightness}%) contrast(${x.contrast}%) saturate(${x.saturation}%) hue-rotate(${x.hue}deg) sepia(${x.sepia}%) blur(${x.blur}px)`;

  function draw() {
    const v = video.current, c = canvas.current;
    if (!v || !c || !v.videoWidth) return;
    const s = state.current;
    const ctx = c.getContext("2d")!;
    ctx.filter = filter(s.g);
    ctx.drawImage(v, 0, 0, c.width, c.height);
    ctx.filter = "none";
    if (s.title) {
      const fs = Math.round(c.height / 11);
      ctx.font = `700 ${fs}px Segoe UI, sans-serif`; ctx.textAlign = "center"; ctx.textBaseline = "bottom";
      ctx.fillStyle = "rgba(0,0,0,.5)"; ctx.fillText(s.title, c.width / 2 + 2, c.height - fs * 0.8 + 2);
      ctx.fillStyle = "#fff"; ctx.fillText(s.title, c.width / 2, c.height - fs * 0.8);
    }
    const [a, b] = s.trim;
    if (s.fade > 0) {
      const k = Math.min(1, Math.max(0, (s.fade - (v.currentTime - a)) / s.fade), 1) + Math.min(1, Math.max(0, (s.fade - (b - v.currentTime)) / s.fade));
      if (k > 0) { ctx.fillStyle = `rgba(0,0,0,${Math.min(1, k)})`; ctx.fillRect(0, 0, c.width, c.height); }
    }
  }

  useEffect(() => {
    let raf = 0;
    const loop = () => {
      raf = requestAnimationFrame(loop);
      const v = video.current;
      if (!v) return;
      draw();
      const now = performance.now();
      if (now - lastUiUpdate.current >= 120) { lastUiUpdate.current = now; setT(v.currentTime); }
      if (!state.current.exporting && !v.paused && v.currentTime >= state.current.trim[1]) { v.pause(); v.currentTime = state.current.trim[0]; setPlaying(false); }
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [url]);

  useEffect(() => () => { if (url) URL.revokeObjectURL(url); }, [url]);
  useEffect(() => { if (video.current) { video.current.playbackRate = speed; video.current.volume = volume; video.current.muted = muted; } }, [speed, volume, muted, url]);

  function open(f: File[]) {
    if (url) URL.revokeObjectURL(url);
    setUrl(URL.createObjectURL(f[0])); setName(f[0].name.replace(/\.[^.]+$/, "")); setG(G0); setPlaying(false);
    logActivity(grading ? "Video Color Grading" : "Video Editor", "open");
  }
  function meta() {
    const v = video.current!, c = canvas.current!;
    const sc = res ? Math.min(1, res / Math.min(v.videoWidth, v.videoHeight)) : 1;
    c.width = Math.round(v.videoWidth * sc); c.height = Math.round(v.videoHeight * sc);
    setDur(v.duration); setTrim([0, v.duration]);
  }
  useEffect(() => {
    const v = video.current, c = canvas.current;
    if (!v || !c || !v.videoWidth) return;
    const sc = res ? Math.min(1, res / Math.min(v.videoWidth, v.videoHeight)) : 1;
    c.width = Math.round(v.videoWidth * sc); c.height = Math.round(v.videoHeight * sc);
  }, [res]);

  const toggle = () => {
    const v = video.current!;
    if (v.paused) { if (v.currentTime < trim[0] || v.currentTime >= trim[1]) v.currentTime = trim[0]; void v.play(); setPlaying(true); } else { v.pause(); setPlaying(false); }
  };

  async function exportVideo() {
    const v = video.current, c = canvas.current;
    if (!v || !c || !v.videoWidth) { notify("warning", "Open a video before exporting"); return; }
    if (typeof MediaRecorder === "undefined" || typeof c.captureStream !== "function") { notify("error", "Video recording is not supported by this runtime"); return; }
    const mime = ["video/webm;codecs=vp9,opus", "video/webm;codecs=vp8,opus", "video/webm", "video/mp4"].find((m) => MediaRecorder.isTypeSupported(m));
    if (!mime) { notify("error", "No supported video encoder"); return; }
    setExporting(true); setProg(0); v.pause();
    let stream: MediaStream | null = null;
    let poll: ReturnType<typeof setInterval> | null = null;
    let recorder: MediaRecorder | null = null;
    try {
      v.currentTime = trim[0];
      await new Promise<void>((resolve, reject) => {
        if (Math.abs(v.currentTime - trim[0]) < 0.02 && v.readyState >= 2) { resolve(); return; }
        const done = () => { cleanup(); resolve(); };
        const failed = () => { cleanup(); reject(new Error("Could not seek to the selected in-point")); };
        const cleanup = () => { v.removeEventListener("seeked", done); v.removeEventListener("error", failed); };
        v.addEventListener("seeked", done, { once: true });
        v.addEventListener("error", failed, { once: true });
      });
      stream = c.captureStream(30);
      try {
        const audio = (v as HTMLVideoElement & { captureStream?: () => MediaStream }).captureStream?.();
        audio?.getAudioTracks().forEach((track) => stream?.addTrack(track));
      } catch { /* source audio capture is optional in restricted runtimes */ }
      recorder = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: Math.min(12_000_000, c.width * c.height * 3) });
      const chunks: Blob[] = [];
      recorder.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
      const done = new Promise<void>((resolve, reject) => {
        recorder!.onstop = () => resolve();
        recorder!.onerror = () => reject(new Error("The video encoder stopped unexpectedly"));
      });
      recorder.start(500);
      v.playbackRate = speed;
      await v.play();
      poll = setInterval(() => {
        setProg(Math.max(0, Math.min(100, ((v.currentTime - trim[0]) / Math.max(0.01, trim[1] - trim[0])) * 100)));
        if (v.currentTime >= trim[1] || v.ended) {
          if (poll) { clearInterval(poll); poll = null; }
          v.pause();
          if (recorder?.state === "recording") recorder.stop();
        }
      }, 100);
      await done;
      const ext = mime.includes("mp4") ? "mp4" : "webm";
      const blob = new Blob(chunks, { type: mime });
      if (!blob.size) throw new Error("The encoder produced an empty file");
      downloadBlob(blob, `${name}-lightwave.${ext}`);
      play("export"); notify("success", "Video exported", `${ext.toUpperCase()} · ${(blob.size / 1048576).toFixed(1)} MB — rendered in real time.`);
      logActivity(grading ? "Video Color Grading" : "Video Editor", "export");
    } catch (e) {
      notify("error", "Video export failed", (e as Error).message);
      if (recorder?.state === "recording") recorder.stop();
    } finally {
      if (poll) clearInterval(poll);
      stream?.getTracks().forEach((track) => track.stop());
      v.pause(); v.playbackRate = speed; v.currentTime = trim[0];
      setExporting(false); setPlaying(false); setProg(0);
    }
  }

  async function exportFrame() {
    const c = canvas.current;
    if (!c || !video.current?.videoWidth) { notify("warning", "Open a video before exporting a frame"); return; }
    try {
      const blob = await canvasToBlob(c, "image/png");
      downloadBlob(blob, `${name}-frame-${Math.round(video.current.currentTime * 1000)}ms.png`);
      play("export"); notify("success", "Frame exported", "Saved the current graded preview as PNG.");
    } catch (e) { notify("error", "Frame export failed", (e as Error).message); }
  }

  const gs: [keyof G, string, number, number][] = [["brightness", "Brightness", 40, 200], ["contrast", "Contrast", 40, 200], ["saturation", "Saturation", 0, 250], ["hue", "Hue rotate", -180, 180], ["sepia", "Warmth (sepia)", 0, 100], ["blur", "Blur", 0, 12]];

  return (
    <div className="flex h-full flex-col">
      <PageHeader title={grading ? "Video Color Grading" : "Video Editor"}
        subtitle="Trim, speed, colour grade, title and fades with a live canvas preview. Browser export is real-time WebM; the Windows edition renders with FFmpeg (H.264/H.265, up to 4K)."
        actions={url && <><Btn onClick={exportFrame}><Download size={15} /> Save frame</Btn><Btn onClick={() => setUrl(null)}><Film size={15} /> New</Btn><Btn primary onClick={exportVideo} disabled={exporting}>{exporting ? <Spinner size={15} /> : <Download size={15} />} Export</Btn></>} />
      {!url ? <div className="grid flex-1 place-items-center"><div className="w-full max-w-xl"><DropZone accept="video/*" onFiles={open} icon={<Video size={34} />} label="Drop a video here or click to open (MP4, WebM, MOV…)" /></div></div> : (
        <div className="flex min-h-0 flex-1 gap-4">
          <div className="lw-panel flex min-w-0 flex-1 flex-col overflow-hidden">
            <div className="lw-stage grid min-h-0 flex-1 place-items-center p-3">
              <video ref={video} src={url} onLoadedMetadata={meta} className="hidden" playsInline crossOrigin="anonymous" />
              <canvas ref={canvas} className="max-h-full max-w-full rounded-md shadow-2xl" />
            </div>
            <div className="space-y-2 border-t border-[var(--lw-border)] p-3">
              {exporting && <div className="flex items-center gap-3 text-xs"><Spinner size={14} /> Rendering… <div className="flex-1"><Progress value={prog} /></div> {Math.round(prog)}%</div>}
              <div className="flex items-center gap-3">
                <Btn sm onClick={toggle} disabled={exporting}>{playing ? <Pause size={14} /> : <Play size={14} />}</Btn>
                <div className="relative h-8 flex-1 rounded-md bg-[var(--lw-field)]" title="Timeline">
                  <div className="absolute inset-y-0 rounded-md bg-[rgba(var(--lw-accent-rgb),.25)] ring-1 ring-[var(--lw-accent)]" style={{ left: `${(trim[0] / (dur || 1)) * 100}%`, width: `${((trim[1] - trim[0]) / (dur || 1)) * 100}%` }} />
                  <div className="absolute inset-y-0 w-0.5 bg-white shadow-[0_0_8px_#fff]" style={{ left: `${(t / (dur || 1)) * 100}%` }} />
                  <input type="range" className="absolute inset-0 h-full w-full cursor-pointer opacity-0" min={0} max={dur} step={0.04} value={t} disabled={exporting}
                    onChange={(e) => { if (video.current) video.current.currentTime = +e.target.value; }} aria-label="Scrub" />
                </div>
                <div className="lw-muted w-28 text-right text-xs tabular-nums">{fmt(t)} / {fmt(dur)}</div>
              </div>
            </div>
          </div>
          <div className="lw-panel a-side w-[300px] shrink-0 overflow-y-auto">
            <Section title="Trim" right={<Scissors size={13} className="lw-muted" />}>
              <Slider label="In point" min={0} max={dur} step={0.05} value={trim[0]} onChange={(v) => setTrim([Math.min(v, trim[1] - 0.1), trim[1]])} unit="s" />
              <Slider label="Out point" min={0} max={dur} step={0.05} value={trim[1]} onChange={(v) => setTrim([trim[0], Math.max(v, trim[0] + 0.1)])} unit="s" />
              <div className="lw-muted text-xs">Output length: {fmt((trim[1] - trim[0]) / speed)}</div>
              <Slider label="Speed" min={0.25} max={3} step={0.25} value={speed} onChange={setSpeed} unit="×" />
            </Section>
            <Section title={grading ? "Look" : "Quick looks"}>
              <div className="grid grid-cols-3 gap-1.5">{LOOKS.map(([n, p]) => <Btn key={n} sm onClick={() => setG({ ...G0, ...p })}>{n}</Btn>)}</div>
            </Section>
            <Section title="Colour grade">{gs.map(([k, l, mn, mx]) => <Slider key={k} label={l} min={mn} max={mx} value={g[k]} onChange={(v) => setG({ ...g, [k]: v })} />)}</Section>
            <Section title="Title & fades">
              <input className="lw-input" placeholder="Title overlay text" value={title} onChange={(e) => setTitle(e.target.value)} />
              <Slider label="Fade in / out" min={0} max={3} step={0.1} value={fade} onChange={setFade} unit="s" />
            </Section>
            <Section title="Output">
              <Field label="Resolution"><select className="lw-input" value={res} onChange={(e) => setRes(+e.target.value)}><option value={0}>Source</option><option value={1080}>1080p</option><option value={720}>720p</option><option value={480}>480p</option></select></Field>
              <div className="lw-muted text-xs">Export plays the clip once in real time, so keep this tab visible. Audio is included.</div>
            </Section>
          </div>
        </div>
      )}
    </div>
  );
}
