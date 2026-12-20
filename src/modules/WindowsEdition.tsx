import { CheckCircle2, CircleDashed, FileWarning, FolderTree, PackageCheck, ShieldCheck } from "lucide-react";
import { PageHeader } from "../components/ui";

type S = "tested" | "partial" | "unrun" | "planned";
const PHASES: [string, string, S][] = [
  ["1", "Architecture, branding & portable foundation (paths, settings, logging, native loader, FFmpeg locator)", "tested"],
  ["2", "Premium UI: welcome/login window with animated waves + glass card is written; full app shell & themes still to port from this web UI", "partial"],
  ["3", "Storage & settings: SQLite schema + atomic JSON settings", "tested"],
  ["4", "Photo Studio — native C++ ImageEngine has exposure/contrast/saturation only", "partial"],
  ["5", "Video Studio — FFmpeg rendering (FFmpeg is bundled + located; no editor yet)", "planned"],
  ["6", "Painting Studio — SkiaSharp brush engine", "planned"],
  ["7", "Remaining modules", "planned"],
  ["8", "Plugin host (isolated load contexts, faulty plugins can't crash the app)", "tested"],
  ["9", "Testing & optimisation: 20 unit tests incl. an end-to-end self-test", "partial"],
  ["10", "Portable ZIP workflow + verifier script written — never executed on a real runner yet", "unrun"],
];
const LABEL: Record<S, string> = { tested: "compiled · unit-tested", partial: "partial", unrun: "written · never run", planned: "not started" };

const TREE = `LightWaveStudio/
├─ LightWaveStudio.exe          ← double-click (self-contained, no .NET install)
├─ LightWaveStudio.dll / .deps.json / .runtimeconfig.json
├─ *.dll                        ← .NET runtime + WPF + e_sqlite3.dll (self-contained publish
│                                 puts RID-specific natives in the root, not runtimes/)
├─ native/                      ← ImageEngine.dll (C++)
├─ libraries/ffmpeg/            ← ffmpeg.exe, ffprobe.exe (fetched in CI)
├─ assets/                      ← branding, icons, sounds, fonts, luts …
├─ plugins/   data/   cache/   logs/   projects/   config/
└─ README.txt`;

export default function WindowsEdition() {
  return (
    <div className="mx-auto max-w-5xl">
      <PageHeader title="Windows Portable Edition" badge="Phase 1 · not yet run on Windows" subtitle="Status of the native WPF / .NET 10 build that lives in the /windows folder of this repository." />

      <div className="lw-panel mb-4 flex gap-3 border-amber-400/40 p-4">
        <FileWarning className="mt-0.5 shrink-0 text-amber-400" size={20} />
        <div className="text-sm">
          <div className="font-medium">Honest status — nothing here has run on Windows yet</div>
          <ul className="lw-muted mt-1.5 list-disc space-y-1 pl-5">
            <li><b>Verified (in a Linux sandbox):</b> the Core library compiles and its 20 unit tests pass (SQLite, hashing, settings, plugin isolation, self-test with the real assets). The WPF project compiles, including XAML, and publishes self-contained for win-x64 (252 files, ≈136 MB unpacked). The C++ ImageEngine compiles (g++) and returns correct results.</li>
            <li><b>Not verified:</b> launching LightWaveStudio.exe, the visual result of the WPF window, MSVC build of the C++ DLL, and the GitHub workflow. No ZIP has been produced or shipped.</li>
            <li>The workflow is the first real end-to-end run. It is designed to fail loudly instead of publishing a broken ZIP.</li>
          </ul>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <div className="lw-panel p-5">
          <div className="mb-3 flex items-center gap-2 font-medium"><PackageCheck size={18} className="text-[var(--lw-accent)]" /> Development phases</div>
          <ul className="space-y-2.5 text-sm">
            {PHASES.map(([n, t, s]) => (
              <li key={n} className="flex items-start gap-2.5">
                {s === "tested" ? <CheckCircle2 size={16} className="mt-0.5 shrink-0 text-[var(--lw-accent)]" /> : s === "planned" ? <CircleDashed size={16} className="lw-muted mt-0.5 shrink-0" /> : <CircleDashed size={16} className="mt-0.5 shrink-0 text-amber-400" />}
                <span><span className="lw-muted">Phase {n} · </span>{t} <span className="lw-chip ml-1">{LABEL[s]}</span></span>
              </li>
            ))}
          </ul>
          <div className="lw-muted mt-3 text-xs">Green = compiled and unit-tested · amber = partial or never run · grey = not started</div>
        </div>
        <div className="space-y-4">
          <div className="lw-panel p-5">
            <div className="mb-3 flex items-center gap-2 font-medium"><FolderTree size={18} className="text-[var(--lw-accent)]" /> Portable layout</div>
            <pre className="overflow-auto font-mono text-[11px] leading-relaxed">{TREE}</pre>
          </div>
          <div className="lw-panel p-5">
            <div className="mb-3 flex items-center gap-2 font-medium"><ShieldCheck size={18} className="text-[var(--lw-accent)]" /> CI verification gates</div>
            <ul className="lw-muted list-disc space-y-1 pl-5 text-sm">
              <li>Required files &amp; folders exist (exe, runtimeconfig, native DLLs, assets)</li>
              <li><code>LightWaveStudio.exe --self-test</code> loads SQLite, ImageEngine.dll, plugins, writes data dirs</li>
              <li>Self-test re-run from a different folder path, as a normal user, with no network</li>
              <li><code>ffmpeg -version</code> from <code>libraries/ffmpeg</code></li>
              <li>ZIP is only uploaded if every check passed</li>
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
}
