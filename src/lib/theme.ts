import { createStore } from "./store";

export type BgStyle = "waves" | "gradient" | "solid";
export type AnimLevel = "full" | "reduced" | "off";

export interface Settings {
  themeId: string;
  accent: string;
  transparency: number; // 0.3 .. 0.95 panel opacity when glass is on
  blur: number; // px
  glass: boolean;
  bgStyle: BgStyle;
  scale: number; // 0.85 .. 1.25
  anim: AnimLevel;
  sound: boolean;
  volume: number;
  customBg: string;
  customPanel: string;
  customText: string;
}

export interface ThemeDef {
  id: string;
  name: string;
  bg1: string;
  bg2: string;
  panel: string; // r,g,b
  text: string; // r,g,b
  glass: boolean;
  light?: boolean;
}

export const THEMES: ThemeDef[] = [
  { id: "glass", name: "Glassmorphism", bg1: "#0a0e22", bg2: "#1d1245", panel: "22,28,58", text: "238,241,255", glass: true },
  { id: "modern", name: "Modern", bg1: "#0f1115", bg2: "#14171d", panel: "24,27,34", text: "236,239,244", glass: false },
  { id: "midnight", name: "Midnight Glass", bg1: "#030615", bg2: "#08224a", panel: "10,20,46", text: "226,238,255", glass: true },
  { id: "studio", name: "Dark Studio", bg1: "#18181a", bg2: "#202023", panel: "38,38,42", text: "230,230,234", glass: false },
  { id: "black", name: "Pure Black", bg1: "#000000", bg2: "#000000", panel: "14,14,14", text: "240,240,240", glass: false },
  { id: "light", name: "Modern Light", bg1: "#e9ecf4", bg2: "#f6f7fb", panel: "255,255,255", text: "22,26,38", glass: false, light: true },
  { id: "custom", name: "Custom", bg1: "#101018", bg2: "#1a1a2a", panel: "30,30,44", text: "235,235,245", glass: false },
];

export const DEFAULT_SETTINGS: Settings = {
  themeId: "glass",
  accent: "#5eead4",
  transparency: 0.55,
  blur: 22,
  glass: true,
  bgStyle: "waves",
  scale: 1,
  anim: "full",
  sound: true,
  volume: 0.5,
  customBg: "#101018",
  customPanel: "#1e1e2c",
  customText: "#ebebf5",
};

export const settingsStore = createStore<Settings>(DEFAULT_SETTINGS, "lw.settings.v1");

export function hexToRgb(hex: string): [number, number, number] {
  const h = hex.replace("#", "");
  const n = parseInt(h.length === 3 ? h.split("").map((c) => c + c).join("") : h, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export function getTheme(s: Settings): ThemeDef {
  const base = THEMES.find((t) => t.id === s.themeId) ?? THEMES[0];
  if (base.id !== "custom") return base;
  const bg = hexToRgb(s.customBg);
  const lighten = (c: number[]) => "#" + c.map((v) => Math.min(255, v + 14).toString(16).padStart(2, "0")).join("");
  return {
    ...base,
    bg1: s.customBg,
    bg2: lighten(bg),
    panel: hexToRgb(s.customPanel).join(","),
    text: hexToRgb(s.customText).join(","),
  };
}

export function applyTheme(s: Settings) {
  const t = getTheme(s);
  const r = document.documentElement;
  const alpha = s.glass ? s.transparency : 1;
  const blur = s.glass ? s.blur : 0;
  const acc = hexToRgb(s.accent);
  r.style.setProperty("--lw-bg1", t.bg1);
  r.style.setProperty("--lw-bg2", t.bg2);
  r.style.setProperty("--lw-panel", `rgba(${t.panel},${alpha})`);
  r.style.setProperty("--lw-panel-solid", `rgb(${t.panel})`);
  r.style.setProperty("--lw-text", `rgb(${t.text})`);
  r.style.setProperty("--lw-muted", `rgba(${t.text},0.62)`);
  r.style.setProperty("--lw-border", `rgba(${t.text},${t.light ? 0.14 : 0.12})`);
  r.style.setProperty("--lw-hover", `rgba(${t.text},0.07)`);
  r.style.setProperty("--lw-field", t.light ? "rgba(0,0,0,0.045)" : "rgba(0,0,0,0.28)");
  r.style.setProperty("--lw-accent", s.accent);
  r.style.setProperty("--lw-accent-rgb", acc.join(","));
  const lum = (0.299 * acc[0] + 0.587 * acc[1] + 0.114 * acc[2]) / 255;
  r.style.setProperty("--lw-on-accent", lum > 0.55 ? "#06121a" : "#ffffff");
  r.style.setProperty("--lw-blur", `${blur}px`);
  r.style.setProperty("--lw-shadow", t.light ? "0 8px 30px rgba(40,50,90,.12)" : "0 10px 40px rgba(0,0,0,.35)");
  const speed = s.anim === "full" ? 1 : s.anim === "reduced" ? 0.4 : 0;
  r.style.setProperty("--lw-speed", String(speed));
  r.style.fontSize = `${16 * s.scale}px`;
  r.dataset.anim = s.anim;
  r.dataset.light = t.light ? "1" : "0";
  r.style.colorScheme = t.light ? "light" : "dark";
}
