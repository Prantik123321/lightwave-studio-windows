import { useEffect, useState } from "react";
import { ArrowRight, Lock, Plus, Trash2, UserRound, WifiOff, ChevronLeft } from "lucide-react";
import { Logo } from "./Logo";
import { WaveBackground } from "./WaveBackground";
import { Btn, Field, Spinner, Switch } from "./ui";
import { GUEST, createProfile, deleteProfile, getRemembered, listProfiles, sessionStore, setRemembered, verifyPassword, type Profile } from "../lib/profiles";
import { play } from "../lib/sound";

type View = "pick" | "create" | "password";
const COLORS = ["#5eead4", "#8b5cf6", "#f472b6", "#fbbf24", "#60a5fa", "#fb7185"];

export function Login() {
  const [booting, setBooting] = useState(true);
  const [profiles, setProfiles] = useState<Profile[]>(listProfiles);
  const [view, setView] = useState<View>(profiles.length ? "pick" : "create");
  const [selected, setSelected] = useState<Profile | null>(null);
  const [remember, setRemember] = useState(true);
  const [pw, setPw] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [name, setName] = useState("");
  const [newPw, setNewPw] = useState("");
  const [color, setColor] = useState(COLORS[0]);

  useEffect(() => {
    play("startup");
    const t = setTimeout(() => {
      setBooting(false);
      const rem = getRemembered();
      const p = listProfiles().find((x) => x.id === rem);
      if (p && !p.hash) enter(p, true);
    }, 1500);
    return () => clearTimeout(t);
  }, []);

  function enter(p: Profile, keep = remember) {
    if (p.id !== "guest") setRemembered(keep ? p.id : null);
    sessionStore.set({ profile: p });
  }

  async function submitPassword() {
    if (!selected) return;
    setBusy(true); setErr("");
    const ok = await verifyPassword(selected, pw);
    setBusy(false);
    if (ok) enter(selected);
    else { setErr("Incorrect password"); play("error"); }
  }

  async function submitCreate() {
    if (!name.trim()) { setErr("Please enter a profile name"); play("warning"); return; }
    setBusy(true);
    const p = await createProfile(name, color, newPw || undefined);
    setBusy(false);
    setProfiles(listProfiles());
    play("success");
    enter(p);
  }

  function pick(p: Profile) {
    play("click");
    setSelected(p); setErr(""); setPw("");
    if (p.hash) setView("password"); else enter(p);
  }

  return (
    <div className="relative h-full w-full overflow-hidden">
      <div className="lw-bg" />
      <div className="absolute inset-0"><WaveBackground intensity={1.2} /></div>

      {booting ? (
        <div className="relative z-10 flex h-full flex-col items-center justify-center gap-6 a-fade">
          <div className="a-pop"><Logo size={92} glow /></div>
          <div className="text-center">
            <div className="text-3xl font-semibold tracking-tight">LightWave <span className="lw-text-grad">Studio</span></div>
            <div className="lw-muted mt-1 text-sm">Starting up…</div>
          </div>
          <div className="w-56"><div className="lw-indeterminate" /></div>
        </div>
      ) : (
        <div className="relative z-10 flex h-full items-center justify-center p-4">
          <div className="lw-panel a-rise w-full max-w-md p-8" style={{ boxShadow: "var(--lw-shadow), 0 0 80px rgba(var(--lw-accent-rgb),.10)" }}>
            <div className="mb-6 flex flex-col items-center text-center">
              <Logo size={58} glow />
              <h1 className="mt-4 text-2xl font-semibold tracking-tight">Welcome to LightWave <span className="lw-text-grad">Studio</span></h1>
              <p className="lw-muted mt-1 text-sm">Photo · Video · Painting — offline-first creative suite</p>
            </div>

            {view === "pick" && (
              <div key="pick" className="a-fade space-y-3">
                <div className="lw-label">Local profiles</div>
                <div className="max-h-56 space-y-2 overflow-auto pr-1">
                  {profiles.map((p) => (
                    <div key={p.id} className="group flex items-center gap-3 rounded-xl border border-[var(--lw-border)] p-2.5 transition hover:border-[rgba(var(--lw-accent-rgb),.55)] hover:bg-[var(--lw-hover)]">
                      <button className="flex flex-1 items-center gap-3 text-left" onClick={() => pick(p)}>
                        <span className="flex h-10 w-10 items-center justify-center rounded-full text-base font-semibold text-black/80" style={{ background: p.color }}>
                          {p.name.charAt(0).toUpperCase()}
                        </span>
                        <span className="flex-1">
                          <span className="block text-sm font-medium">{p.name}</span>
                          <span className="lw-muted flex items-center gap-1 text-xs">{p.hash ? <><Lock size={11} /> Password protected</> : "No password"}</span>
                        </span>
                        <ArrowRight size={16} className="lw-muted opacity-0 transition group-hover:opacity-100" />
                      </button>
                      <button
                        title="Delete profile" className="lw-muted rounded-lg p-1.5 opacity-0 transition hover:text-rose-400 group-hover:opacity-100"
                        onClick={() => { if (confirm(`Delete profile "${p.name}"? Its local settings stay on this device.`)) { deleteProfile(p.id); const l = listProfiles(); setProfiles(l); if (!l.length) setView("create"); } }}
                      ><Trash2 size={15} /></button>
                    </div>
                  ))}
                </div>
                <Btn onClick={() => { setView("create"); setErr(""); }} className="w-full"><Plus size={15} /> Create new profile</Btn>
              </div>
            )}

            {view === "password" && selected && (
              <form key="pw" className="a-fade space-y-3" onSubmit={(e) => { e.preventDefault(); void submitPassword(); }}>
                <button type="button" className="lw-muted flex items-center gap-1 text-xs hover:text-[var(--lw-text)]" onClick={() => setView("pick")}><ChevronLeft size={14} /> Back</button>
                <div className="flex items-center gap-3">
                  <span className="flex h-11 w-11 items-center justify-center rounded-full font-semibold text-black/80" style={{ background: selected.color }}>{selected.name.charAt(0).toUpperCase()}</span>
                  <div><div className="font-medium">{selected.name}</div><div className="lw-muted text-xs">Enter your local password</div></div>
                </div>
                <input autoFocus type="password" className="lw-input" placeholder="Password" value={pw} onChange={(e) => setPw(e.target.value)} />
                {err && <div className="text-xs text-rose-400">{err}</div>}
                <Btn primary type="submit" className="w-full" disabled={busy}>{busy ? <Spinner size={16} /> : "Unlock"}</Btn>
              </form>
            )}

            {view === "create" && (
              <form key="create" className="a-fade space-y-3" onSubmit={(e) => { e.preventDefault(); void submitCreate(); }}>
                {profiles.length > 0 && (
                  <button type="button" className="lw-muted flex items-center gap-1 text-xs hover:text-[var(--lw-text)]" onClick={() => setView("pick")}><ChevronLeft size={14} /> Back to profiles</button>
                )}
                <Field label="Profile name"><input className="lw-input" autoFocus value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Alex" maxLength={32} /></Field>
                <Field label="Password (optional)"><input type="password" className="lw-input" value={newPw} onChange={(e) => setNewPw(e.target.value)} placeholder="Leave empty for no password" autoComplete="new-password" /></Field>
                <div className="flex items-center gap-2">
                  {COLORS.map((c) => (
                    <button type="button" key={c} onClick={() => setColor(c)} className="h-6 w-6 rounded-full transition hover:scale-110" style={{ background: c, outline: color === c ? "2px solid var(--lw-text)" : "none", outlineOffset: 2 }} aria-label={`Color ${c}`} />
                  ))}
                </div>
                {err && <div className="text-xs text-rose-400">{err}</div>}
                <Btn primary type="submit" className="w-full" disabled={busy}>{busy ? <Spinner size={16} /> : <>Create &amp; continue <ArrowRight size={15} /></>}</Btn>
                <p className="lw-muted text-center text-[11px]">Passwords are hashed (PBKDF2-SHA256, 210k iterations) and never stored in plain text.</p>
              </form>
            )}

            <div className="mt-5 space-y-3 border-t border-[var(--lw-border)] pt-4">
              <Switch checked={remember} onChange={setRemember} label="Remember profile" hint="Skip this screen next time (not for password-protected profiles)" />
              <div className="grid grid-cols-2 gap-2">
                <Btn onClick={() => enter(GUEST, false)}><UserRound size={15} /> Guest mode</Btn>
                <Btn onClick={() => enter(GUEST, false)}><WifiOff size={15} /> Continue offline</Btn>
              </div>
              <button className="lw-muted mx-auto block text-xs underline-offset-2 hover:underline" onClick={() => enter(GUEST, false)}>Skip login</button>
            </div>
          </div>
        </div>
      )}
      <div className="lw-muted absolute bottom-3 left-0 right-0 z-10 text-center text-[11px]">No online account required · All data stays on this device</div>
    </div>
  );
}
