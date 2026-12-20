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

  async function compress() {
    setBusy(true);
    const input: Zippable = {};
    for (const f of files) input[f.name] = [new Uint8Array(await f.arrayBuffer()), { level: level as 0 }];
    zip(input, (err, out) => {
      setBusy(false);
      if (err) { notify("error", "Compression failed", err.message); return; }
      const total = files.reduce((a, f) => a + f.size, 0);
      downloadBlob(new Blob([out as BlobPart], { type: "application/zip" }), "lightwave-archive.zip");
      play("export");
      notify("success", "ZIP created", `${formatBytes(total)} → ${formatBytes(out.length)} (${Math.round((1 - out.length / Math.max(1, total)) * 100)}% saved)`);
      logActivity("File Compression", `zip ${files.length} files`);
    });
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
