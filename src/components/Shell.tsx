import { useEffect, useRef, useState } from "react";
import { Bell, CheckCircle2, ChevronsLeft, ChevronsRight, Info, LogOut, Search, TriangleAlert, X, XCircle } from "lucide-react";
import { ALL, GROUPS, MODULES } from "../modules/registry";
import { Logo } from "./Logo";
import { WaveBackground } from "./WaveBackground";
import { navStore } from "../lib/nav";
import { toastStore, dismiss, type ToastKind } from "../lib/toast";
import { sessionStore, setRemembered } from "../lib/profiles";
import { settingsStore } from "../lib/theme";
import { play } from "../lib/sound";
import { timeAgo } from "../lib/util";

const KIND_ICON: Record<ToastKind, React.ReactNode> = {
  info: <Info size={18} className="text-sky-400" />,
  success: <CheckCircle2 size={18} className="text-emerald-400" />,
  warning: <TriangleAlert size={18} className="text-amber-400" />,
  error: <XCircle size={18} className="text-rose-400" />,
};

export function Shell() {
  const { page } = navStore.use();
  const { toasts, history } = toastStore.use();
  const { profile } = sessionStore.use();
  const s = settingsStore.use();
  const [collapsed, setCollapsed] = useState(false);
  const [bell, setBell] = useState(false);
  const [q, setQ] = useState("");
  const [seen, setSeen] = useState(0);
  const search = useRef<HTMLInputElement>(null);
  const current = ALL.find((m) => m.id === page) ?? ALL[0];
  const Page = current.component;

  useEffect(() => {
    const k = (e: KeyboardEvent) => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") { e.preventDefault(); search.current?.focus(); } };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, []);

  const go = (id: string) => { play("click"); navStore.set({ page: id }); setQ(""); };
  const results = q.trim() ? MODULES.filter((m) => (m.name + m.desc).toLowerCase().includes(q.toLowerCase())).slice(0, 6) : [];
  const unread = Math.max(0, history.length - seen);

  function logout() {
    play("shutdown");
    setRemembered(null);
    setTimeout(() => { navStore.set({ page: "home" }); sessionStore.set({ profile: null }); }, 250);
  }

  const NavBtn = ({ id, name, icon }: { id: string; name: string; icon: React.ReactNode }) => (
    <button className={`lw-nav ${page === id ? "active" : ""}`} onClick={() => go(id)} title={collapsed ? name : undefined} style={collapsed ? { justifyContent: "center", padding: ".6rem" } : undefined}>
      <span className="shrink-0">{icon}</span>
      {!collapsed && <span className="truncate">{name}</span>}
    </button>
  );

  return (
    <div className="relative flex h-full w-full overflow-hidden" data-bg={s.bgStyle}>
      <div className="lw-bg" />
      {s.bgStyle === "waves" && <div className="absolute inset-0 opacity-60"><WaveBackground intensity={0.7} /></div>}

      <aside className="lw-panel a-side relative z-10 m-3 mr-0 flex shrink-0 flex-col overflow-hidden transition-[width] duration-300" style={{ width: collapsed ? 64 : 244 }}>
        <div className="flex items-center gap-2.5 px-3.5 py-3.5">
          <Logo size={32} />
          {!collapsed && <div className="a-fade leading-tight"><div className="text-sm font-semibold">LightWave</div><div className="lw-text-grad text-xs font-semibold tracking-widest">STUDIO</div></div>}
        </div>
        <nav className="min-h-0 flex-1 space-y-0.5 overflow-y-auto px-2 pb-2">
          <NavBtn id="home" name="Home" icon={ALL[0].icon} />
          {GROUPS.map((g) => (
            <div key={g} className="pt-3">
              {!collapsed ? <div className="lw-label px-2.5 pb-1">{g}</div> : <div className="mx-3 my-1 border-t border-[var(--lw-border)]" />}
              {MODULES.filter((m) => m.group === g).map((m) => <NavBtn key={m.id} id={m.id} name={m.name} icon={m.icon} />)}
            </div>
          ))}
        </nav>
        <div className="space-y-0.5 border-t border-[var(--lw-border)] p-2">
          <NavBtn id="windows" name="Windows Edition" icon={ALL[1].icon} />
          <NavBtn id="settings" name="Settings" icon={ALL[2].icon} />
          <button className="lw-nav" onClick={() => { play("click"); setCollapsed(!collapsed); }} style={collapsed ? { justifyContent: "center" } : undefined} aria-label="Toggle sidebar">
            {collapsed ? <ChevronsRight size={17} /> : <><ChevronsLeft size={17} /><span>Collapse</span></>}
          </button>
        </div>
      </aside>

      <div className="relative z-10 flex min-w-0 flex-1 flex-col">
        <header className="flex items-center gap-3 px-5 py-3">
          <div className="relative w-full max-w-sm">
            <Search size={15} className="lw-muted absolute left-3 top-3" />
            <input ref={search} className="lw-input !rounded-full !pl-9" placeholder="Search tools (Ctrl+K)" value={q} onChange={(e) => setQ(e.target.value)} />
            {results.length > 0 && (
              <ul className="lw-panel a-pop absolute left-0 right-0 top-12 z-30 p-1.5">
                {results.map((m) => <li key={m.id}><button className="lw-nav" onClick={() => go(m.id)}>{m.icon}<span className="text-[var(--lw-text)]">{m.name}</span></button></li>)}
              </ul>
            )}
          </div>
          <div className="flex-1" />
          <div className="relative">
            <button className="lw-btn !rounded-full !p-2.5" aria-label="Notifications" onClick={() => { setBell(!bell); setSeen(history.length); }}>
              <Bell size={16} />
              {unread > 0 && <span className="absolute -right-0.5 -top-0.5 grid h-4 min-w-4 place-items-center rounded-full bg-[var(--lw-accent)] px-1 text-[10px] font-bold text-[var(--lw-on-accent)]">{unread}</span>}
            </button>
            {bell && (
              <div className="lw-panel a-pop absolute right-0 top-12 z-40 w-80 p-3">
                <div className="mb-2 flex justify-between"><span className="text-sm font-medium">Notifications</span><button className="lw-muted text-xs hover:underline" onClick={() => toastStore.set({ history: [] })}>Clear</button></div>
                <ul className="max-h-72 space-y-2 overflow-auto">
                  {history.length === 0 && <li className="lw-muted py-4 text-center text-xs">You're all caught up.</li>}
                  {history.map((h) => <li key={h.id} className="flex gap-2.5 text-sm">{KIND_ICON[h.kind]}<div className="min-w-0"><div>{h.title}</div>{h.body && <div className="lw-muted text-xs">{h.body}</div>}<div className="lw-muted text-[10px]">{timeAgo(h.t)}</div></div></li>)}
                </ul>
              </div>
            )}
          </div>
          <div className="lw-panel-flat flex items-center gap-2 rounded-full py-1 pl-1 pr-3">
            <span className="grid h-7 w-7 place-items-center rounded-full text-xs font-bold text-black/80" style={{ background: profile?.color }}>{profile?.name.charAt(0).toUpperCase()}</span>
            <span className="text-sm">{profile?.name}</span>
            <button className="lw-muted ml-1 hover:text-[var(--lw-text)]" title="Sign out" aria-label="Sign out" onClick={logout}><LogOut size={15} /></button>
          </div>
        </header>
        <main className="min-h-0 flex-1 overflow-auto px-5 pb-5" onClick={() => bell && setBell(false)}>
          <div key={page} className={`a-page ${current.full ? "h-full" : ""}`}><Page /></div>
        </main>
      </div>

      <div className="pointer-events-none fixed bottom-4 right-4 z-[70] flex w-80 flex-col gap-2">
        {toasts.map((t) => (
          <div key={t.id} className="lw-panel a-toast pointer-events-auto flex items-start gap-3 p-3.5" role="status">
            {KIND_ICON[t.kind]}
            <div className="min-w-0 flex-1"><div className="text-sm font-medium">{t.title}</div>{t.body && <div className="lw-muted text-xs">{t.body}</div>}</div>
            <button className="lw-muted hover:text-[var(--lw-text)]" onClick={() => dismiss(t.id)} aria-label="Dismiss"><X size={14} /></button>
          </div>
        ))}
      </div>
    </div>
  );
}
