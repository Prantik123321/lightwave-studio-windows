import { useState } from "react";
import { FolderTree, Play } from "lucide-react";
import { Btn, Empty, PageHeader, Progress, Spinner } from "../components/ui";
import { categoryOf } from "./StorageAnalyzer";
import { notify } from "../lib/toast";
import { play } from "../lib/sound";
import { logActivity } from "../lib/activity";

type DirH = FileSystemDirectoryHandle & { values(): AsyncIterable<FileSystemHandle> };
interface Plan { handle: FileSystemFileHandle; name: string; cat: string }

export default function FileOrganizer() {
  const [root, setRoot] = useState<DirH | null>(null);
  const [plan, setPlan] = useState<Plan[]>([]);
  const [busy, setBusy] = useState(false);
  const [prog, setProg] = useState(0);

  async function pick() {
    if (!window.showDirectoryPicker) { notify("warning", "Folder access isn't supported in this browser", "Use a Chromium-based browser or the Windows edition."); return; }
    try {
      const d = (await window.showDirectoryPicker({ mode: "readwrite" })) as DirH;
      const p: Plan[] = [];
      for await (const h of d.values()) if (h.kind === "file") p.push({ handle: h as FileSystemFileHandle, name: h.name, cat: categoryOf(h.name) });
      setRoot(d); setPlan(p);
    } catch (e) { if ((e as Error).name !== "AbortError") notify("error", "Could not open folder", (e as Error).message); }
  }

  async function apply() {
    if (!root) return;
    setBusy(true); setProg(0);
    let moved = 0;
    try {
      for (let i = 0; i < plan.length; i++) {
        const p = plan[i];
        const sub = await root.getDirectoryHandle(p.cat, { create: true });
        let name = p.name, n = 1;
        const exists = async (nm: string) => {
          try { await sub.getFileHandle(nm); return true; }
          catch (e) {
            if ((e as DOMException).name === "NotFoundError") return false;
            throw e;
          }
        };
        while (await exists(name)) name = p.name.replace(/(\.[^.]*)?$/, ` (${n++})$1`);
        const file = await p.handle.getFile();
        const destination = await sub.getFileHandle(name, { create: true });
        const out = await destination.createWritable();
        try {
          await out.write(file);
          await out.close();
        } catch (e) {
          try { await out.abort(); } catch { /* best effort */ }
          try { await sub.removeEntry(name); } catch { /* best effort */ }
          throw e;
        }

        // Verify bytes in bounded chunks before removing the original. A size-only check
        // could silently accept a truncated or corrupted copy of the same length.
        const check = await destination.getFile();
        let identical = check.size === file.size;
        const chunkSize = 1024 * 1024;
        for (let offset = 0; identical && offset < file.size; offset += chunkSize) {
          const end = Math.min(file.size, offset + chunkSize);
          const [sourceBytes, copiedBytes] = await Promise.all([
            file.slice(offset, end).arrayBuffer(),
            check.slice(offset, end).arrayBuffer(),
          ]);
          const a = new Uint8Array(sourceBytes);
          const b = new Uint8Array(copiedBytes);
          for (let j = 0; j < a.length; j++) {
            if (a[j] !== b[j]) { identical = false; break; }
          }
        }
        if (identical) { await root.removeEntry(p.name); moved++; }
        else {
          try { await sub.removeEntry(name); } catch { /* preserve the original even if cleanup fails */ }
          throw new Error(`Verification failed for "${p.name}". The original file was kept.`);
        }
        setProg(((i + 1) / plan.length) * 100);
      }
      play("success"); notify("success", `Organized ${moved} files`, "Files were copied, verified, then removed from the original location.");
      logActivity("File Organizer", `organize ${moved}`);
      setPlan([]);
    } catch (e) { notify("error", "Organizing stopped", (e as Error).message); }
    setBusy(false);
  }

  const groups = plan.reduce<Record<string, Plan[]>>((a, p) => ((a[p.cat] ??= []).push(p), a), {});
  return (
    <div>
      <PageHeader title="File Organizer" subtitle="Sort the files in a folder into sub-folders by type. Review the plan first — each file is copied and size-verified before the original is removed."
        actions={<>{plan.length > 0 && <Btn primary onClick={apply} disabled={busy}>{busy ? <Spinner size={15} /> : <Play size={15} />} Organize {plan.length} files</Btn>}<Btn onClick={pick}><FolderTree size={15} /> Choose folder…</Btn></>} />
      {busy && <div className="lw-panel mb-4 p-4"><Progress value={prog} /></div>}
      {plan.length === 0 ? <div className="lw-panel"><Empty icon={<FolderTree size={30} />} title={root ? "Nothing to organize" : "No folder selected"} body={root ? "This folder has no loose files." : "Pick a folder (e.g. Downloads). Only top-level files are moved; existing sub-folders are untouched."} /></div> : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {Object.entries(groups).sort().map(([cat, items]) => (
            <div key={cat} className="lw-panel a-pop p-4">
              <div className="mb-2 flex justify-between font-medium"><span>{cat}/</span><span className="lw-chip">{items.length}</span></div>
              <ul className="lw-muted max-h-48 space-y-0.5 overflow-auto text-xs">{items.map((i) => <li key={i.name} className="truncate">{i.name}</li>)}</ul>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
