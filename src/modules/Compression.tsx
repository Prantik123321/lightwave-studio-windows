import { useState } from "react";
import { Archive, Download, FileText, FolderArchive, Trash2 } from "lucide-react";
import { zip, unzip, type Zippable } from "fflate";
import { Btn, DropZone, Empty, Field, PageHeader, Slider, Spinner } from "../components/ui";
import { downloadBlob, formatBytes } from "../lib/util";
import { notify } from "../lib/toast";
import { play } from "../lib/sound";
import { logActivity } from "../lib/activity";

interface Entry { name: string; size: number; data: Uint8Array }

export default function Compression() {
  const [files, setFiles] = useState<File[]>([]);
  const [level, setLevel] = useState(6);
  const [busy, setBusy] = useState(false);
  const [extracted, setExtracted] = useState<Entry[]>([]);
  const [archiveName, setArchiveName] = useState("");
  const [zipName, setZipName] = useState("lightwave-archive");

  async function compress() {
    if (!files.length) return;
    setBusy(true);
    try {
      const input: Zippable = {};
      const used = new Set<string>();
      for (const f of files) {
        const relative = (f as File & { webkitRelativePath?: string }).webkitRelativePath || f.name;
        const safePath = relative.replace(/\\/g, "/").split("/").filter((part) => part && part !== "." && part !== "..").join("/");
        const cleanPath = safePath || "unnamed-file";
        let entryName = cleanPath, n = 2;
        while (used.has(entryName.toLowerCase())) {
          const slash = cleanPath.lastIndexOf("/");
          const dir = slash >= 0 ? cleanPath.slice(0, slash + 1) : "";
          const base = slash >= 0 ? cleanPath.slice(slash + 1) : cleanPath;
          const dot = base.lastIndexOf(".");
          const stem = dot > 0 ? base.slice(0, dot) : base;
          const ext = dot > 0 ? base.slice(dot) : "";
          entryName = `${dir}${stem} (${n++})${ext}`;
        }
        used.add(entryName.toLowerCase());
        input[entryName] = [new Uint8Array(await f.arrayBuffer()), { level: level as 0 }];
      }
      zip(input, (err, out) => {
        setBusy(false);
        if (err) { notify("error", "Compression failed", err.message); return; }
        const total = files.reduce((a, f) => a + f.size, 0);
        const fileName = (zipName.trim() || "lightwave-archive").replace(/\.zip$/i, "").replace(/[<>:"/\\|?*\\u0000-\\u001F]/g, "-").trim() + ".zip";
        downloadBlob(new Blob([out as BlobPart], { type: "application/zip" }), fileName);
        play("export");
        notify("success", "ZIP created", `${files.length} files · ${formatBytes(total)} → ${formatBytes(out.length)} · ${formatBytes(Math.max(0, total - out.length))} saved`);
        logActivity("File Compression", `zip ${files.length} files`);
      });
    } catch (e) {
      setBusy(false);
      notify("error", "Could not prepare ZIP", (e as Error).message);
    }
  }

  async function open(fs: File[]) {
    const f = fs[0];
    setBusy(true);
    unzip(new Uint8Array(await f.arrayBuffer()), (err, out) => {
      setBusy(false);
      if (err) { notify("error", "Not a valid ZIP archive", err.message); return; }
      setArchiveName(f.name);
      setExtracted(Object.entries(out).filter(([n]) => !n.endsWith("/")).map(([name, data]) => ({ name, size: data.length, data })));
      logActivity("File Compression", "extract");
    });
  }

  return (
    <div>
      <PageHeader title="File Compression" subtitle="Create ZIP archives or open and extract existing ones. Runs fully offline." />
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="lw-panel space-y-4 p-5">
          <div className="flex items-center gap-2 font-medium"><Archive size={18} className="text-[var(--lw-accent)]" /> Create ZIP</div>
          <DropZone compact multiple onFiles={(f) => setFiles((p) => [...p, ...f])} label="Add files to compress" />
          {files.length === 0 ? <Empty icon={<FileText size={26} />} title="No files added" /> : (
            <ul className="max-h-60 divide-y divide-[var(--lw-border)] overflow-auto text-sm">
              {files.map((f, i) => (
                <li key={i} className="flex items-center gap-2 py-2"><span className="min-w-0 flex-1 truncate">{f.name}</span><span className="lw-muted text-xs">{formatBytes(f.size)}</span>
                  <button className="lw-muted hover:text-rose-400" onClick={() => setFiles((p) => p.filter((_, j) => j !== i))}><Trash2 size={14} /></button></li>
              ))}
            </ul>
          )}
          <Field label="Archive name"><input className="lw-input" value={zipName} maxLength={80} onChange={(e) => setZipName(e.target.value)} placeholder="lightwave-archive" /></Field>
          <Field label="Compression level"><Slider label="" min={0} max={9} value={level} onChange={setLevel} /></Field>
          <Btn primary className="w-full" disabled={!files.length || busy} onClick={compress}>{busy ? <Spinner size={15} /> : <FolderArchive size={15} />} Create ZIP</Btn>
        </div>
        <div className="lw-panel space-y-4 p-5">
          <div className="flex items-center gap-2 font-medium"><FolderArchive size={18} className="text-[var(--lw-accent)]" /> Open / extract ZIP</div>
          <DropZone compact accept=".zip" onFiles={open} label="Open a .zip archive" />
          {extracted.length > 0 && (
            <>
              <div className="lw-muted text-xs">{archiveName} · {extracted.length} files · {formatBytes(extracted.reduce((a, e) => a + e.size, 0))} uncompressed</div>
              <ul className="max-h-72 divide-y divide-[var(--lw-border)] overflow-auto text-sm">
                {extracted.map((e) => (
                  <li key={e.name} className="flex items-center gap-2 py-2"><span className="min-w-0 flex-1 truncate">{e.name}</span><span className="lw-muted text-xs">{formatBytes(e.size)}</span>
                    <button className="lw-btn lw-btn-sm" onClick={() => downloadBlob(new Blob([e.data as BlobPart]), e.name.split("/").pop() || e.name)}><Download size={12} /></button></li>
                ))}
              </ul>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
