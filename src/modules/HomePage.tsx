import { ArrowRight, WifiOff } from "lucide-react";
import { MODULES, GROUPS } from "./registry";
import { sessionStore } from "../lib/profiles";
import { navStore } from "../lib/nav";
import { Logo } from "../components/Logo";

export default function HomePage() {
  const { profile } = sessionStore.use();
  const h = new Date().getHours();
  const greet = h < 5 ? "Working late" : h < 12 ? "Good morning" : h < 18 ? "Good afternoon" : "Good evening";
  const go = (id: string) => navStore.set({ page: id });
  const featured = MODULES.filter((m) => ["photo", "grade", "paint", "video"].includes(m.id));

  return (
    <div className="mx-auto max-w-6xl">
      <div className="lw-panel a-rise relative mb-8 overflow-hidden p-8">
        <div className="pointer-events-none absolute -right-10 -top-10 opacity-20"><Logo size={260} /></div>
        <div className="relative max-w-xl">
          <div className="lw-chip lw-chip-accent mb-3"><WifiOff size={12} /> Offline-first · all tools below work without internet (except Weather &amp; News)</div>
          <h1 className="text-4xl font-semibold tracking-tight">{greet}, <span className="lw-text-grad">{profile?.name ?? "creator"}</span>.</h1>
          <p className="lw-muted mt-2">Pick a tool to start creating. Everything is processed locally on your device.</p>
        </div>
      </div>

      <div className="mb-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {featured.map((m, i) => (
          <button key={m.id} onClick={() => go(m.id)} className="lw-panel lw-card-hover a-rise group p-5 text-left" style={{ animationDelay: `${i * 60}ms` }}>
            <div className="mb-4 grid h-11 w-11 place-items-center rounded-xl bg-[rgba(var(--lw-accent-rgb),.14)] text-[var(--lw-accent)] ring-1 ring-[rgba(var(--lw-accent-rgb),.3)] [&>svg]:h-5 [&>svg]:w-5">{m.icon}</div>
            <div className="font-medium">{m.name}</div>
            <div className="lw-muted mt-1 text-xs">{m.desc}</div>
            <div className="mt-3 flex items-center gap-1 text-xs text-[var(--lw-accent)] opacity-0 transition group-hover:opacity-100">Open <ArrowRight size={12} /></div>
          </button>
        ))}
      </div>

      {GROUPS.map((g) => (
        <section key={g} className="mb-6">
          <div className="lw-label mb-2.5">{g}</div>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {MODULES.filter((m) => m.group === g).map((m) => (
              <button key={m.id} onClick={() => go(m.id)} className="lw-panel-flat lw-card-hover flex items-center gap-3 p-3.5 text-left">
                <span className="text-[var(--lw-accent)]">{m.icon}</span>
                <span className="min-w-0 flex-1"><span className="block text-sm font-medium">{m.name}{m.online && <span className="lw-chip ml-2">online</span>}</span><span className="lw-muted block truncate text-xs">{m.desc}</span></span>
              </button>
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}
