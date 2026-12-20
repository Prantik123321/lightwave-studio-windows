import { useEffect, useState } from "react";
import { Cpu, Globe, HardDrive, Monitor, Wifi } from "lucide-react";
import { PageHeader } from "../components/ui";
import { formatBytes } from "../lib/util";

type NavEx = Navigator & {
  deviceMemory?: number;
  connection?: { effectiveType?: string; downlink?: number; rtt?: number; saveData?: boolean };
  userAgentData?: { platform?: string; brands?: { brand: string; version: string }[] };
  getBattery?: () => Promise<{ level: number; charging: boolean }>;
};

function gpuInfo(): { vendor: string; renderer: string; webgl2: boolean } {
  try {
    const c = document.createElement("canvas");
    const gl = (c.getContext("webgl2") || c.getContext("webgl")) as WebGL2RenderingContext | null;
    if (!gl) return { vendor: "n/a", renderer: "WebGL unavailable (CPU fallback)", webgl2: false };
    const ext = gl.getExtension("WEBGL_debug_renderer_info");
    return {
      vendor: ext ? gl.getParameter(ext.UNMASKED_VENDOR_WEBGL) : gl.getParameter(gl.VENDOR),
      renderer: ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER),
      webgl2: typeof WebGL2RenderingContext !== "undefined" && gl instanceof WebGL2RenderingContext,
    };
  } catch { return { vendor: "n/a", renderer: "n/a", webgl2: false }; }
}

export default function SystemInfo() {
  const n = navigator as NavEx;
  const [online, setOnline] = useState(navigator.onLine);
  const [storage, setStorage] = useState<{ usage?: number; quota?: number }>({});
  const [battery, setBattery] = useState<string>("n/a");
  const gpu = gpuInfo();

  useEffect(() => {
    const on = () => setOnline(true), off = () => setOnline(false);
    window.addEventListener("online", on); window.addEventListener("offline", off);
    void navigator.storage?.estimate?.().then(setStorage);
    void n.getBattery?.().then((b) => setBattery(`${Math.round(b.level * 100)}%${b.charging ? " (charging)" : ""}`)).catch(() => undefined);
    return () => { window.removeEventListener("online", on); window.removeEventListener("offline", off); };
  }, []);

  const groups: { title: string; icon: React.ReactNode; rows: [string, string][] }[] = [
    { title: "Processor & memory", icon: <Cpu size={18} />, rows: [
      ["Logical CPU cores", String(navigator.hardwareConcurrency ?? "n/a")],
      ["Device memory", n.deviceMemory ? `≥ ${n.deviceMemory} GB` : "n/a (not exposed)"],
      ["Platform", n.userAgentData?.platform ?? navigator.platform ?? "n/a"],
      ["Battery", battery],
    ] },
    { title: "Graphics", icon: <Monitor size={18} />, rows: [
      ["GPU vendor", String(gpu.vendor)], ["GPU renderer", String(gpu.renderer)], ["WebGL 2", gpu.webgl2 ? "Yes" : "No"],
      ["Screen", `${screen.width} × ${screen.height} @ ${window.devicePixelRatio}x`], ["Colour depth", `${screen.colorDepth}-bit`],
      ["HDR display", matchMedia("(dynamic-range: high)").matches ? "Yes" : "No"], ["Wide gamut (P3)", matchMedia("(color-gamut: p3)").matches ? "Yes" : "No"],
    ] },
    { title: "Storage", icon: <HardDrive size={18} />, rows: [
      ["App storage used", storage.usage !== undefined ? formatBytes(storage.usage) : "n/a"],
      ["App storage quota", storage.quota !== undefined ? formatBytes(storage.quota) : "n/a"],
    ] },
    { title: "Network", icon: <Wifi size={18} />, rows: [
      ["Status", online ? "Online" : "Offline"], ["Connection", n.connection?.effectiveType ?? "n/a"],
      ["Downlink", n.connection?.downlink ? `${n.connection.downlink} Mbps` : "n/a"], ["Latency (RTT)", n.connection?.rtt ? `${n.connection.rtt} ms` : "n/a"],
    ] },
    { title: "Environment", icon: <Globe size={18} />, rows: [
      ["Language", navigator.language], ["Time zone", Intl.DateTimeFormat().resolvedOptions().timeZone],
      ["User agent", navigator.userAgent], ["Secure context", window.isSecureContext ? "Yes" : "No"],
      ["Service workers", "serviceWorker" in navigator ? "Supported" : "No"], ["File System Access API", "showDirectoryPicker" in window ? "Supported" : "Not supported"],
      ["MediaRecorder", typeof MediaRecorder !== "undefined" ? "Supported" : "No"],
    ] },
  ];

  return (
    <div>
      <PageHeader title="System Information" subtitle="Hardware and environment details visible to the app. The Windows edition reports full WMI details (CPU model, RAM, disks, GPU driver)." />
      <div className="grid gap-4 lg:grid-cols-2">
        {groups.map((g) => (
          <div key={g.title} className="lw-panel p-4">
            <div className="mb-3 flex items-center gap-2 font-medium"><span className="text-[var(--lw-accent)]">{g.icon}</span>{g.title}</div>
            <dl className="divide-y divide-[var(--lw-border)] text-sm">
              {g.rows.map(([k, v]) => <div key={k} className="flex justify-between gap-4 py-2"><dt className="lw-muted shrink-0">{k}</dt><dd className="break-all text-right">{v}</dd></div>)}
            </dl>
          </div>
        ))}
      </div>
    </div>
  );
}
