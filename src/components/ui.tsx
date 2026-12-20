import { useRef, useState, type ReactNode, type DragEvent } from "react";
import { Upload } from "lucide-react";
import { play } from "../lib/sound";

export function Btn({
  children, onClick, primary, danger, sm, disabled, on, title, className = "", type = "button",
}: {
  children: ReactNode; onClick?: () => void; primary?: boolean; danger?: boolean; sm?: boolean;
  disabled?: boolean; on?: boolean; title?: string; className?: string; type?: "button" | "submit";
}) {
  return (
    <button
      type={type}
      title={title}
      disabled={disabled}
      onClick={() => {
        play("click");
        onClick?.();
      }}
      className={`lw-btn ${primary ? "lw-btn-primary" : ""} ${danger ? "lw-btn-danger" : ""} ${sm ? "lw-btn-sm" : ""} ${on ? "on" : ""} ${className}`}
    >
      {children}
    </button>
  );
}

export function Slider({
  label, value, min = -100, max = 100, step = 1, onChange, unit = "", accent,
}: {
  label: string; value: number; min?: number; max?: number; step?: number;
  onChange: (v: number) => void; unit?: string; accent?: string;
}) {
  const p = ((value - min) / (max - min)) * 100;
  return (
    <label className="block select-none">
      <div className="mb-1 flex items-center justify-between text-xs">
        <span className="lw-muted">{label}</span>
        <button
          type="button"
          className="tabular-nums hover:underline"
          title="Double-click to reset"
          onDoubleClick={() => onChange(min < 0 ? 0 : min)}
          style={accent ? { color: accent } : undefined}
        >
          {step < 1 ? value.toFixed(2) : Math.round(value)}{unit}
        </button>
      </div>
      <input
        type="range" className="lw-range" min={min} max={max} step={step} value={value}
        style={{ ["--p" as string]: `${p}%` }}
        onChange={(e) => onChange(parseFloat(e.target.value))}
        onDoubleClick={() => onChange(min < 0 ? 0 : min)}
      />
    </label>
  );
}

export function Switch({ checked, onChange, label, hint }: { checked: boolean; onChange: (v: boolean) => void; label?: string; hint?: string }) {
  return (
    <div className="flex items-center justify-between gap-4">
      {label && (
        <div className="min-w-0">
          <div className="text-sm">{label}</div>
          {hint && <div className="lw-muted text-xs">{hint}</div>}
        </div>
      )}
      <button
        type="button" role="switch" aria-checked={checked} className="lw-switch"
        onClick={() => { play("toggle"); onChange(!checked); }}
      />
    </div>
  );
}

export function Section({ title, children, right }: { title: string; children: ReactNode; right?: ReactNode }) {
  return (
    <div className="border-b border-[var(--lw-border)] px-4 py-3.5">
      <div className="mb-3 flex items-center justify-between">
        <div className="lw-label">{title}</div>
        {right}
      </div>
      <div className="space-y-3">{children}</div>
    </div>
  );
}

export function PageHeader({ title, subtitle, actions, badge }: { title: string; subtitle?: string; actions?: ReactNode; badge?: string }) {
  return (
    <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
      <div>
        <div className="flex items-center gap-3">
          <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
          {badge && <span className="lw-chip lw-chip-accent">{badge}</span>}
        </div>
        {subtitle && <p className="lw-muted mt-1 max-w-2xl text-sm">{subtitle}</p>}
      </div>
      <div className="flex flex-wrap gap-2">{actions}</div>
    </div>
  );
}

export function DropZone({
  onFiles, accept, multiple, label = "Drop files here or click to browse", compact, icon,
}: {
  onFiles: (f: File[]) => void; accept?: string; multiple?: boolean; label?: string; compact?: boolean; icon?: ReactNode;
}) {
  const ref = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  const drop = (e: DragEvent) => {
    e.preventDefault(); setOver(false);
    const files = Array.from(e.dataTransfer.files);
    if (files.length) { play("import"); onFiles(multiple ? files : files.slice(0, 1)); }
  };
  return (
    <div
      onDragOver={(e) => { e.preventDefault(); setOver(true); }}
      onDragLeave={() => setOver(false)}
      onDrop={drop}
      onClick={() => ref.current?.click()}
      className={`flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed text-center transition-colors ${compact ? "gap-1 p-4" : "gap-3 p-10"} ${over ? "border-[var(--lw-accent)] bg-[rgba(var(--lw-accent-rgb),.08)]" : "border-[var(--lw-border)] hover:border-[rgba(var(--lw-accent-rgb),.5)]"}`}
    >
      <div className="text-[var(--lw-accent)]">{icon ?? <Upload size={compact ? 20 : 30} />}</div>
      <div className="text-sm">{label}</div>
      <input
        ref={ref} type="file" hidden accept={accept} multiple={multiple}
        onChange={(e) => {
          const f = Array.from(e.target.files ?? []);
          if (f.length) { play("import"); onFiles(f); }
          e.target.value = "";
        }}
      />
    </div>
  );
}

export function Spinner({ size = 18 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" className="a-spin" fill="none">
      <circle cx="12" cy="12" r="9" stroke="var(--lw-border)" strokeWidth="3" />
      <path d="M21 12a9 9 0 0 0-9-9" stroke="var(--lw-accent)" strokeWidth="3" strokeLinecap="round" />
    </svg>
  );
}

export function Progress({ value }: { value: number }) {
  return (
    <div className="lw-progress"><div style={{ width: `${Math.max(0, Math.min(100, value))}%` }} /></div>
  );
}

export function Empty({ icon, title, body }: { icon: ReactNode; title: string; body?: string }) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 py-14 text-center">
      <div className="lw-muted opacity-70">{icon}</div>
      <div className="font-medium">{title}</div>
      {body && <div className="lw-muted max-w-sm text-sm">{body}</div>}
    </div>
  );
}

export function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="block">
      <div className="lw-label mb-1.5">{label}</div>
      {children}
    </label>
  );
}

export function Dialog({ open, onClose, title, children }: { open: boolean; onClose: () => void; title: string; children: ReactNode }) {
  if (!open) return null;
  return (
    <div className="a-fade fixed inset-0 z-[60] flex items-center justify-center bg-black/50 p-4" onMouseDown={onClose}>
      <div className="lw-panel a-pop w-full max-w-md p-5" onMouseDown={(e) => e.stopPropagation()} role="dialog" aria-label={title}>
        <div className="mb-3 text-lg font-semibold">{title}</div>
        {children}
      </div>
    </div>
  );
}
