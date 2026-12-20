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
        const exists = async (nm: string) => { try { await sub.getFileHandle(nm); return true; } catch { return false; } };
        while (await exists(name)) name = p.name.replace(/(\.[^.]*)?$/, ` (${n++})$1`);
        const file = await p.handle.getFile();
        const out = await (await sub.getFileHandle(name, { create: true })).createWritable();
        await out.write(file); await out.close();
        // only delete the original once the copy is verified
        const check = await (await sub.getFileHandle(name)).getFile();
        if (check.size === file.size) { await root.removeEntry(p.name); moved++; }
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
