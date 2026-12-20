import { Palette as PaletteIcon, RotateCcw, Volume2 } from "lucide-react";
import { Btn, Field, PageHeader, Slider, Switch } from "../components/ui";
import { DEFAULT_SETTINGS, THEMES, getTheme, settingsStore, type BgStyle, type AnimLevel } from "../lib/theme";
import { play } from "../lib/sound";
import { notify } from "../lib/toast";
import { sessionStore, setRemembered } from "../lib/profiles";

const ACCENTS = ["#5eead4", "#38bdf8", "#8b5cf6", "#f472b6", "#fb923c", "#facc15", "#4ade80", "#f43f5e"];

export default function SettingsPage() {
  const s = settingsStore.use();
  const set = settingsStore.set;
  const { profile } = sessionStore.use();
  return (
    <div>
      <PageHeader title="Settings" subtitle="Appearance, animation and sound. Changes apply instantly and are saved on this device."
        actions={<Btn onClick={() => { set(DEFAULT_SETTINGS); notify("info", "Settings reset to defaults"); }}><RotateCcw size={15} /> Reset</Btn>} />
      <div className="grid gap-4 xl:grid-cols-2">
        <div className="lw-panel space-y-5 p-5">
          <div className="flex items-center gap-2 font-medium"><PaletteIcon size={18} className="text-[var(--lw-accent)]" /> Theme</div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {THEMES.map((t) => {
              const th = t.id === "custom" ? getTheme({ ...s, themeId: "custom" }) : t;
              return (
                <button key={t.id} onClick={() => { play("click"); set({ themeId: t.id, glass: t.glass }); }}
                  className={`overflow-hidden rounded-xl border text-left transition hover:-translate-y-0.5 ${s.themeId === t.id ? "lw-glow border-[var(--lw-accent)]" : "border-[var(--lw-border)]"}`}>
                  <div className="relative h-16" style={{ background: `linear-gradient(135deg,${th.bg1},${th.bg2})` }}>
                    <div className="absolute inset-2 rounded-md border" style={{ background: `rgba(${th.panel},${t.glass ? 0.6 : 1})`, borderColor: `rgba(${th.text},.2)`, backdropFilter: t.glass ? "blur(4px)" : undefined }}>
                      <div className="m-1.5 h-1.5 w-8 rounded" style={{ background: s.accent }} /><div className="mx-1.5 h-1 w-12 rounded" style={{ background: `rgba(${th.text},.3)` }} />
                    </div>
                  </div>
                  <div className="px-2.5 py-1.5 text-xs">{t.name}</div>
                </button>
              );
            })}
          </div>
          {s.themeId === "custom" && (
            <div className="a-fade grid grid-cols-3 gap-3">
              <Field label="Background"><input type="color" value={s.customBg} onChange={(e) => set({ customBg: e.target.value })} /></Field>
              <Field label="Panels"><input type="color" value={s.customPanel} onChange={(e) => set({ customPanel: e.target.value })} /></Field>
              <Field label="Text"><input type="color" value={s.customText} onChange={(e) => set({ customText: e.target.value })} /></Field>
            </div>
          )}
          <Field label="Accent colour">
            <div className="flex flex-wrap items-center gap-2">
              {ACCENTS.map((c) => <button key={c} aria-label={c} onClick={() => set({ accent: c })} className="h-7 w-7 rounded-full transition hover:scale-110" style={{ background: c, outline: s.accent === c ? "2px solid var(--lw-text)" : "none", outlineOffset: 2 }} />)}
              <input type="color" value={s.accent} onChange={(e) => set({ accent: e.target.value })} />
            </div>
          </Field>
          <div className="space-y-4 border-t border-[var(--lw-border)] pt-4">
            <Switch label="Glass effects" hint="Translucent panels with background blur. Turn off for best performance." checked={s.glass} onChange={(v) => set({ glass: v })} />
            {s.glass && <>
              <Slider label="Panel transparency" min={0.3} max={0.95} step={0.01} value={s.transparency} onChange={(v) => set({ transparency: v })} />
              <Slider label="Blur intensity" min={0} max={40} value={s.blur} onChange={(v) => set({ blur: v })} unit="px" />
            </>}
            <Field label="Background style">
              <div className="flex gap-2">{(["waves", "gradient", "solid"] as BgStyle[]).map((b) => <Btn key={b} on={s.bgStyle === b} onClick={() => set({ bgStyle: b })}>{b[0].toUpperCase() + b.slice(1)}</Btn>)}</div>
            </Field>
            <Slider label="Interface scale" min={0.85} max={1.25} step={0.05} value={s.scale} onChange={(v) => set({ scale: v })} />
          </div>
        </div>

        <div className="space-y-4">
          <div className="lw-panel space-y-4 p-5">
            <div className="font-medium">Animation</div>
            <div className="flex gap-2">
              {([["full", "Full"], ["reduced", "Reduced"], ["off", "Off"]] as [AnimLevel, string][]).map(([k, n]) => <Btn key={k} on={s.anim === k} onClick={() => set({ anim: k })}>{n}</Btn>)}
            </div>
            <p className="lw-muted text-xs">Reduced halves durations and lowers the background frame-rate. Off disables all transitions and keeps a static background — recommended for low-end devices.</p>
            {window.matchMedia("(prefers-reduced-motion: reduce)").matches && s.anim === "full" && <p className="text-xs text-amber-400">Your system requests reduced motion — consider choosing Reduced or Off.</p>}
          </div>
          <div className="lw-panel space-y-4 p-5">
            <div className="flex items-center gap-2 font-medium"><Volume2 size={18} className="text-[var(--lw-accent)]" /> Sound</div>
            <Switch label="Interface sounds" checked={s.sound} onChange={(v) => set({ sound: v })} />
            <Slider label="Volume" min={0} max={1} step={0.05} value={s.volume} onChange={(v) => set({ volume: v })} />
            <div className="flex flex-wrap gap-1.5">
              {(["startup", "click", "toggle", "success", "error", "warning", "import", "export", "notification", "shutdown"] as const).map((n) => <Btn key={n} sm onClick={() => play(n)}>{n}</Btn>)}
            </div>
          </div>
          <div className="lw-panel space-y-3 p-5">
            <div className="font-medium">Profile</div>
            <div className="text-sm">Signed in locally as <b>{profile?.name}</b>.</div>
            <Btn onClick={() => { setRemembered(null); notify("info", "Profile will no longer be remembered"); }}>Forget remembered profile</Btn>
          </div>
        </div>
      </div>
    </div>
  );
}
