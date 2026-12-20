import { useMemo, useState } from "react";
import { Activity, Trash2 } from "lucide-react";
import { Btn, Empty, PageHeader } from "../components/ui";
import { clearActivity, readActivity } from "../lib/activity";
import { timeAgo } from "../lib/util";

export default function Analytics() {
  const [ver, setVer] = useState(0);
  const events = useMemo(() => readActivity(), [ver]);
  const byModule = useMemo(() => {
    const m: Record<string, number> = {};
    events.forEach((e) => (m[e.module] = (m[e.module] ?? 0) + 1));
    return Object.entries(m).sort((a, b) => b[1] - a[1]);
  }, [events]);
  const days = useMemo(() => {
    const out: { label: string; n: number }[] = [];
    for (let i = 13; i >= 0; i--) {
      const d = new Date(); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - i);
      const s = d.getTime(), e = s + 86400000;
      out.push({ label: d.toLocaleDateString(undefined, { weekday: "short", day: "numeric" }), n: events.filter((x) => x.t >= s && x.t < e).length });
    }
    return out;
  }, [events]);
  const maxD = Math.max(1, ...days.map((d) => d.n));
  const maxM = Math.max(1, ...byModule.map((m) => m[1]));
  const actions = events.filter((e) => e.action !== "open").length;

  return (
    <div>
      <PageHeader title="Activity Analytics" subtitle="Your own usage statistics, recorded locally only. Nothing is ever sent anywhere."
        actions={<Btn danger onClick={() => { if (confirm("Clear all activity history?")) { clearActivity(); setVer((v) => v + 1); } }}><Trash2 size={15} /> Clear</Btn>} />
      {events.length === 0 ? <div className="lw-panel"><Empty icon={<Activity size={30} />} title="No activity yet" body="Open modules and use tools — your stats will appear here." /></div> : (
        <div className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-3">
            {[["Total events", events.length], ["Tool actions", actions], ["Modules used", byModule.length]].map(([k, v]) => (
              <div key={k as string} className="lw-panel p-4"><div className="lw-muted text-xs">{k}</div><div className="text-3xl font-semibold lw-text-grad">{v}</div></div>
            ))}
          </div>
          <div className="lw-panel p-5">
            <div className="mb-4 font-medium">Last 14 days</div>
            <div className="flex h-40 items-end gap-2">
              {days.map((d) => (
                <div key={d.label} className="group flex flex-1 flex-col items-center gap-1" title={`${d.label}: ${d.n}`}>
                  <div className="w-full rounded-t-md transition-all" style={{ height: `${(d.n / maxD) * 100}%`, minHeight: d.n ? 4 : 2, background: d.n ? "linear-gradient(180deg,var(--lw-accent),#8b5cf6)" : "var(--lw-border)" }} />
                  <div className="lw-muted text-[9px]">{d.label.split(" ")[1] ?? d.label}</div>
                </div>
              ))}
            </div>
          </div>
          <div className="grid gap-4 lg:grid-cols-2">
            <div className="lw-panel p-5">
              <div className="mb-3 font-medium">Most used modules</div>
              <ul className="space-y-2.5">{byModule.map(([m, n]) => <li key={m}><div className="mb-1 flex justify-between text-xs"><span>{m}</span><span className="lw-muted">{n}</span></div><div className="lw-progress"><div style={{ width: `${(n / maxM) * 100}%` }} /></div></li>)}</ul>
            </div>
            <div className="lw-panel p-5">
              <div className="mb-3 font-medium">Recent activity</div>
              <ul className="max-h-72 divide-y divide-[var(--lw-border)] overflow-auto text-sm">
                {[...events].reverse().slice(0, 30).map((e, i) => <li key={i} className="flex justify-between gap-3 py-1.5"><span><b className="font-medium">{e.module}</b> <span className="lw-muted">· {e.action}</span></span><span className="lw-muted shrink-0 text-xs">{timeAgo(e.t)}</span></li>)}
              </ul>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
