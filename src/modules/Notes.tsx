import { useEffect, useMemo, useState } from "react";
import { Download, NotebookPen, Pin, PinOff, Plus, Search, Trash2 } from "lucide-react";
import { Btn, Empty, PageHeader } from "../components/ui";
import { createStore } from "../lib/store";
import { downloadBlob, timeAgo, uid } from "../lib/util";
import { logActivity } from "../lib/activity";

interface Note { id: string; title: string; body: string; pinned: boolean; updated: number }
const store = createStore<{ notes: Note[] }>({ notes: [] }, "lw.notes.v1");

export default function Notes() {
  const { notes } = store.use();
  const [sel, setSel] = useState<string | null>(notes[0]?.id ?? null);
  const [q, setQ] = useState("");
  const note = notes.find((n) => n.id === sel) ?? null;

  const list = useMemo(() => {
    const f = q.trim().toLowerCase();
    return notes
      .filter((n) => !f || n.title.toLowerCase().includes(f) || n.body.toLowerCase().includes(f))
      .sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.updated - a.updated);
  }, [notes, q]);

  useEffect(() => { if (sel && !notes.find((n) => n.id === sel)) setSel(notes[0]?.id ?? null); }, [notes, sel]);

  const patch = (id: string, p: Partial<Note>) => store.set((s) => ({ notes: s.notes.map((n) => (n.id === id ? { ...n, ...p, updated: Date.now() } : n)) }));
  const add = () => {
    const n: Note = { id: uid(), title: "Untitled note", body: "", pinned: false, updated: Date.now() };
    store.set((s) => ({ notes: [n, ...s.notes] })); setSel(n.id); logActivity("Local Notes", "create");
  };
  const del = (id: string) => store.set((s) => ({ notes: s.notes.filter((n) => n.id !== id) }));
  const words = note ? (note.body.trim() ? note.body.trim().split(/\s+/).length : 0) : 0;

  return (
    <div className="flex h-full flex-col">
      <PageHeader title="Local Notes" subtitle="Private notes saved on this device. Search, pin and export as Markdown."
        actions={<Btn primary onClick={add}><Plus size={15} /> New note</Btn>} />
      <div className="grid min-h-0 flex-1 gap-4 md:grid-cols-[280px_1fr]">
        <div className="lw-panel flex min-h-0 flex-col p-3">
          <div className="relative mb-2"><Search size={14} className="lw-muted absolute left-3 top-3" /><input className="lw-input !pl-8" placeholder="Search notes" value={q} onChange={(e) => setQ(e.target.value)} /></div>
          <div className="min-h-0 flex-1 space-y-1 overflow-auto">
            {list.length === 0 && <Empty icon={<NotebookPen size={28} />} title="No notes" body="Create your first note." />}
            {list.map((n) => (
              <div key={n.id} className={`lw-nav !items-start !whitespace-normal ${sel === n.id ? "active" : ""}`} onClick={() => setSel(n.id)} role="button" tabIndex={0}>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1 truncate text-[var(--lw-text)]">{n.pinned && <Pin size={11} className="text-[var(--lw-accent)]" />}{n.title || "Untitled"}</div>
                  <div className="truncate text-[11px]">{n.body.slice(0, 60) || "Empty"} · {timeAgo(n.updated)}</div>
                </div>
              </div>
            ))}
          </div>
        </div>
        <div className="lw-panel flex min-h-0 flex-col p-4">
          {!note ? <Empty icon={<NotebookPen size={30} />} title="Select or create a note" /> : (
            <>
              <div className="mb-3 flex items-center gap-2">
                <input className="min-w-0 flex-1 bg-transparent text-xl font-semibold outline-none" value={note.title} onChange={(e) => patch(note.id, { title: e.target.value })} placeholder="Title" />
                <Btn sm onClick={() => patch(note.id, { pinned: !note.pinned })} title="Pin">{note.pinned ? <PinOff size={14} /> : <Pin size={14} />}</Btn>
                <Btn sm onClick={() => downloadBlob(new Blob([`# ${note.title}\n\n${note.body}`], { type: "text/markdown" }), `${note.title || "note"}.md`)} title="Export"><Download size={14} /></Btn>
                <Btn sm danger onClick={() => del(note.id)} title="Delete"><Trash2 size={14} /></Btn>
              </div>
              <textarea className="prose-note min-h-0 flex-1 resize-none bg-transparent text-sm leading-relaxed outline-none" value={note.body} onChange={(e) => patch(note.id, { body: e.target.value })} placeholder="Start writing…" />
              <div className="lw-muted mt-2 text-xs">{words} words · {note.body.length} characters · saved automatically</div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
