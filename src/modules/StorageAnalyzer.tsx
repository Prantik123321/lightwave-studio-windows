import { useEffect, useState } from "react";
import { FolderSearch } from "lucide-react";
import { Btn, Empty, PageHeader, Progress, Spinner } from "../components/ui";
import { formatBytes } from "../lib/util";
import { notify } from "../lib/toast";
import { logActivity } from "../lib/activity";

declare global {
  interface Window { showDirectoryPicker?: (o?: { mode?: "read" | "readwrite" }) => Promise<FileSystemDirectoryHandle> }
}
type DirH = FileSystemDirectoryHandle & { values(): AsyncIterable<FileSystemHandle> };

const CATS: Record<string, string[]> = {
  Images: ["jpg", "jpeg", "png", "gif", "webp", "bmp", "svg", "tif", "tiff", "heic", "avif", "raw", "cr2", "nef", "arw", "dng", "psd"],
  Video: ["mp4", "mov", "mkv", "avi", "webm", "wmv", "m4v", "flv"],
  Audio: ["mp3", "wav", "flac", "aac", "ogg", "m4a", "wma"],
  Documents: ["pdf", "doc", "docx", "xls", "xlsx", "ppt", "pptx", "txt", "md", "rtf", "csv", "odt"],
  Archives: ["zip", "rar", "7z", "tar", "gz", "iso"],
  Code: ["js", "ts", "tsx", "jsx", "py", "cs", "cpp", "h", "json", "html", "css", "xml", "sql", "java"],
};
const COLORS: Record<string, string> = { Images: "#5eead4", Video: "#8b5cf6", Audio: "#f472b6", Documents: "#60a5fa", Archives: "#fbbf24", Code: "#4ade80", Other: "#94a3b8" };
export const categoryOf = (name: string) => {
  const e = name.split(".").pop()?.toLowerCase() ?? "";
  return Object.entries(CATS).find(([, l]) => l.includes(e))?.[0] ?? "Other";
};

interface Scan { total: number; files: number; cats: Record<string, { size: number; count: number }>; biggest: { path: string; size: number }[] }

export default function StorageAnalyzer() {
  const [est, setEst] = useState<{ usage?: number; quota?: number }>({});
  const [keys, setKeys] = useState<[string, number][]>([]);
  const [scan, setScan] = useState<Scan | null>(null);
  const [scanning, setScanning] = useState<string | null>(null);

  useEffect(() => {
    void navigator.storage?.estimate?.().then(setEst);
    const ks: [string, number][] = [];
    for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i)!; ks.push([k, (k.length + (localStorage.getItem(k)?.length ?? 0)) * 2]); }
    setKeys(ks.sort((a, b) => b[1] - a[1]));
  }, []);

  async function pickFolder() {
    if (!window.showDirectoryPicker) { notify("warning", "Folder access isn't supported in this browser", "Use a Chromium-based browser, or the Windows edition."); return; }
    try {
      const root = (await window.showDirectoryPicker()) as DirH;
      const s: Scan = { total: 0, files: 0, cats: {}, biggest: [] };
      let n = 0;
      const walk = async (dir: DirH, path: string) => {
        for await (const h of dir.values()) {
          if (h.kind === "directory") await walk(h as DirH, `${path}${h.name}/`);
          else {
            const f = await (h as FileSystemFileHandle).getFile();
            const c = categoryOf(f.name);
            s.total += f.size; s.files++;
            s.cats[c] = { size: (s.cats[c]?.size ?? 0) + f.size, count: (s.cats[c]?.count ?? 0) + 1 };
            s.biggest.push({ path: path + f.name, size: f.size });
            if (s.biggest.length > 200) { s.biggest.sort((a, b) => b.size - a.size); s.biggest.length = 50; }
            if (++n % 200 === 0) setScanning(`${path} (${n} files…)`);
          }
        }
      };
      setScanning("Starting…");
      await walk(root, "");
      s.biggest.sort((a, b) => b.size - a.size); s.biggest = s.biggest.slice(0, 15);
      setScan(s); logActivity("Storage Analyzer", "scan folder");
    } catch (e) { if ((e as Error).name !== "AbortError") notify("error", "Scan failed", (e as Error).message); }
    setScanning(null);
  }

  const pct = est.usage && est.quota ? (est.usage / est.quota) * 100 : 0;
  return (
    <div>
      <PageHeader title="Storage Analyzer" subtitle="See what uses space: app data, and any folder you choose (scanned locally, read-only)."
        actions={<Btn primary onClick={pickFolder} disabled={!!scanning}>{scanning ? <Spinner size={15} /> : <FolderSearch size={15} />} Analyze folder…</Btn>} />
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="lw-panel space-y-3 p-5">
          <div className="font-medium">App storage</div>
          <div className="flex justify-between text-sm"><span className="lw-muted">Used</span><span>{est.usage !== undefined ? formatBytes(est.usage) : "n/a"} of {est.quota ? formatBytes(est.quota) : "n/a"}</span></div>
          <Progress value={pct} />
          <div className="lw-label pt-2">Local settings & data keys</div>
          <ul className="divide-y divide-[var(--lw-border)] text-sm">
            {keys.slice(0, 10).map(([k, v]) => <li key={k} className="flex justify-between py-1.5"><span className="truncate">{k}</span><span className="lw-muted">{formatBytes(v)}</span></li>)}
            {keys.length === 0 && <li className="lw-muted py-2 text-xs">Nothing stored yet.</li>}
          </ul>
        </div>
        <div className="lw-panel p-5">
          {scanning && <div className="mb-3 flex items-center gap-2 text-sm"><Spinner size={15} /><span className="truncate">{scanning}</span></div>}
          {!scan ? <Empty icon={<FolderSearch size={30} />} title="No folder analyzed" body="Choose a folder to see a breakdown by file type and the largest files." /> : (
            <div className="space-y-4">
              <div className="flex justify-between"><div><div className="text-2xl font-semibold">{formatBytes(scan.total)}</div><div className="lw-muted text-xs">{scan.files.toLocaleString()} files</div></div></div>
              <div className="flex h-3 overflow-hidden rounded-full">{Object.entries(scan.cats).map(([c, v]) => <div key={c} title={c} style={{ width: `${(v.size / Math.max(1, scan.total)) * 100}%`, background: COLORS[c] }} />)}</div>
              <ul className="space-y-1.5 text-sm">
                {Object.entries(scan.cats).sort((a, b) => b[1].size - a[1].size).map(([c, v]) => (
                  <li key={c} className="flex items-center gap-2"><span className="h-2.5 w-2.5 rounded-full" style={{ background: COLORS[c] }} /><span className="flex-1">{c}</span><span className="lw-muted text-xs">{v.count} files</span><span className="w-20 text-right">{formatBytes(v.size)}</span></li>
                ))}
              </ul>
              <div className="lw-label">Largest files</div>
              <ul className="divide-y divide-[var(--lw-border)] text-xs">{scan.biggest.map((b) => <li key={b.path} className="flex justify-between gap-3 py-1.5"><span className="truncate">{b.path}</span><span className="lw-muted shrink-0">{formatBytes(b.size)}</span></li>)}</ul>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
