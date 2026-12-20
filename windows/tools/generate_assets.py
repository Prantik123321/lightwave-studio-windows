#!/usr/bin/env python3
"""
LightWave Studio - original asset generator (pure Python standard library).

Generates:
  assets/branding/  logo.svg, logo-<size>.png (transparent), LightWaveStudio.ico (multi-resolution)
  assets/icons/     SVG icon set grouped by purpose
  assets/sounds/    10 WAV cues (startup, shutdown, click, toggle, success, error, warning, import, export, notification)
  assets/themes/    theme JSON files
  assets/lut/       identity.cube

Usage:  python tools/generate_assets.py [output_dir]      (default: ./assets)
"""
import json
import math
import os
import struct
import sys
import wave
import zlib

OUT = sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(__file__), "..", "assets")
OUT = os.path.abspath(OUT)


def mk(*p):
    d = os.path.join(OUT, *p)
    os.makedirs(os.path.dirname(d) if "." in os.path.basename(d) else d, exist_ok=True)
    return d


# --------------------------------------------------------------------------- logo
TEAL = (94, 234, 212)
VIOLET = (139, 92, 246)
WAVES = [  # base y, amplitude, frequency, phase, stroke width, alpha  (64-unit space)
    (38.0, 9.0, 0.068, 0.6, 5.0, 1.00),
    (27.0, 6.0, 0.080, 1.9, 3.2, 0.55),
    (50.0, 4.5, 0.090, 3.1, 2.4, 0.32),
]
X0, X1 = 9.0, 55.0


def wave_y(w, x):
    return w[0] + w[1] * math.sin(w[2] * x * 2 + w[3])


def wave_dy(w, x):
    return w[1] * w[2] * 2 * math.cos(w[2] * x * 2 + w[3])


def lerp(a, b, t):
    return tuple(a[i] + (b[i] - a[i]) * t for i in range(3))


def clamp(v, lo=0.0, hi=1.0):
    return lo if v < lo else hi if v > hi else v


def render_logo(size):
    """Analytic anti-aliased rendering of the logo -> RGBA bytes."""
    s = 64.0 / size
    px = bytearray(size * size * 4)
    for j in range(size):
        y = (j + 0.5) * s
        for i in range(size):
            x = (i + 0.5) * s
            # rounded tile SDF
            r = 16.0
            qx, qy = abs(x - 32) - (30.5 - r), abs(y - 32) - (30.5 - r)
            d = math.hypot(max(qx, 0), max(qy, 0)) + min(max(qx, qy), 0) - r
            tile = clamp(0.5 - d / s)
            if tile <= 0:
                continue
            # tile gradient (deep navy)
            t = (y / 64.0)
            col = lerp((27, 35, 80), (10, 14, 34), t)
            # rim light
            rim = clamp(0.5 - (abs(d + 0.8)) / s) * 0.5
            gt = clamp((x + y) / 128.0)
            gc = lerp(TEAL, VIOLET, gt)
            col = lerp(col, gc, rim)
            # waves
            for w in WAVES:
                if x < X0 - w[4] / 2 or x > X1 + w[4] / 2:
                    continue
                xc = clamp(x, X0, X1)
                dist = math.hypot(x - xc, 0)
                yy = wave_y(w, xc)
                dy = wave_dy(w, xc)
                dd = abs(y - yy) / math.sqrt(1 + dy * dy)
                dd = math.hypot(dd, dist) if dist > 0 else dd
                cov = clamp(0.5 - (dd - w[4] / 2) / s) * w[5]
                if cov > 0:
                    col = lerp(col, lerp(TEAL, VIOLET, clamp((xc - X0) / (X1 - X0))), cov)
            k = (j * size + i) * 4
            px[k], px[k + 1], px[k + 2], px[k + 3] = int(col[0]), int(col[1]), int(col[2]), int(tile * 255)
    return bytes(px)


def png_bytes(size, rgba):
    raw = b"".join(b"\x00" + rgba[y * size * 4:(y + 1) * size * 4] for y in range(size))

    def chunk(t, d):
        c = struct.pack(">I", len(d)) + t + d
        return c + struct.pack(">I", zlib.crc32(t + d) & 0xFFFFFFFF)

    return (b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", struct.pack(">IIBBBBB", size, size, 8, 6, 0, 0, 0))
            + chunk(b"IDAT", zlib.compress(raw, 9)) + chunk(b"IEND", b""))


def logo_svg():
    def path(w):
        pts = []
        x = X0
        while x <= X1 + 0.01:
            pts.append((x, wave_y(w, x)))
            x += 1.0
        return "M" + " L".join(f"{a:.2f} {b:.2f}" for a, b in pts)

    paths = "\n  ".join(
        f'<path d="{path(w)}" fill="none" stroke="url(#g)" stroke-opacity="{w[5]}" stroke-width="{w[4]}" stroke-linecap="round" stroke-linejoin="round"/>'
        for w in WAVES)
    return f'''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="256" height="256">
  <defs>
    <linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#5eead4"/><stop offset="1" stop-color="#8b5cf6"/></linearGradient>
    <linearGradient id="t" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1b2350"/><stop offset="1" stop-color="#0a0e22"/></linearGradient>
  </defs>
  <rect x="1.5" y="1.5" width="61" height="61" rx="16" fill="url(#t)" stroke="url(#g)" stroke-opacity=".6" stroke-width="1.5"/>
  {paths}
</svg>
'''


def build_branding():
    d = os.path.join(OUT, "branding")
    os.makedirs(d, exist_ok=True)
    with open(os.path.join(d, "logo.svg"), "w", encoding="utf-8") as f:
        f.write(logo_svg())
    pngs = {}
    for sz in (16, 24, 32, 48, 64, 128, 256, 512):
        data = png_bytes(sz, render_logo(sz))
        pngs[sz] = data
        with open(os.path.join(d, f"logo-{sz}.png"), "wb") as f:
            f.write(data)
    # multi-resolution ICO with PNG-compressed entries (Vista+)
    sizes = [16, 24, 32, 48, 64, 128, 256]
    head = struct.pack("<HHH", 0, 1, len(sizes))
    offset = 6 + 16 * len(sizes)
    entries, blobs = b"", b""
    for sz in sizes:
        data = pngs[sz]
        entries += struct.pack("<BBBBHHII", sz % 256, sz % 256, 0, 0, 1, 32, len(data), offset)
        blobs += data
        offset += len(data)
    with open(os.path.join(d, "LightWaveStudio.ico"), "wb") as f:
        f.write(head + entries + blobs)
    print("branding: svg, png x8, ico")


# --------------------------------------------------------------------------- icons
ICONS = {
    "navigation": {
        "home": '<path d="M3 11l9-8 9 8"/><path d="M5 10v10h14V10"/>',
        "settings": '<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M4.9 19.1L7 17M17 7l2.1-2.1"/>',
        "folder": '<path d="M3 6a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>',
        "notifications": '<path d="M6 16V11a6 6 0 0 1 12 0v5l2 2H4z"/><path d="M10 21h4"/>',
        "search": '<circle cx="11" cy="11" r="7"/><path d="M21 21l-5-5"/>',
        "profile": '<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 4-6 8-6s8 2 8 6"/>',
    },
    "toolbar": {
        "open": '<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v2H3z"/><path d="M3 11h18l-2 8H5z"/>',
        "save": '<path d="M5 3h12l4 4v14H5z"/><path d="M8 3v6h8V3M8 21v-7h8v7"/>',
        "export": '<path d="M12 3v12M7 8l5-5 5 5"/><path d="M4 17v3h16v-3"/>',
        "import": '<path d="M12 15V3M7 10l5 5 5-5"/><path d="M4 17v3h16v-3"/>',
        "undo": '<path d="M9 14L4 9l5-5"/><path d="M4 9h10a6 6 0 0 1 0 12h-3"/>',
        "redo": '<path d="M15 14l5-5-5-5"/><path d="M20 9H10a6 6 0 0 0 0 12h3"/>',
        "zoom-in": '<circle cx="11" cy="11" r="7"/><path d="M21 21l-5-5M11 8v6M8 11h6"/>',
    },
    "photo": {
        "crop": '<path d="M6 2v14a2 2 0 0 0 2 2h14"/><path d="M2 6h14a2 2 0 0 1 2 2v14"/>',
        "exposure": '<rect x="3" y="3" width="18" height="18" rx="3"/><path d="M8 12h8M12 8v8"/>',
        "color": '<circle cx="9" cy="9" r="6"/><circle cx="15" cy="9" r="6"/><circle cx="12" cy="15" r="6"/>',
        "histogram": '<path d="M3 20V9M8 20V4M13 20v-8M18 20V7M3 20h18"/>',
        "rotate": '<path d="M21 12a9 9 0 1 1-3-6.7"/><path d="M21 3v6h-6"/>',
    },
    "video": {
        "play": '<path d="M7 4l13 8-13 8z"/>',
        "pause": '<path d="M7 4v16M17 4v16"/>',
        "cut": '<circle cx="6" cy="6" r="3"/><circle cx="6" cy="18" r="3"/><path d="M8.5 8L20 20M8.5 16L20 4"/>',
        "timeline": '<path d="M3 6h18M3 12h12M3 18h16"/>',
        "film": '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M7 4v16M17 4v16M3 9h4M3 15h4M17 9h4M17 15h4"/>',
    },
    "painting": {
        "brush": '<path d="M18 3l3 3-9 9-4 1 1-4z"/><path d="M7 16c-3 0-4 2-4 5 3 0 5-1 5-4"/>',
        "eraser": '<path d="M20 20H9L3 14l10-10 8 8z"/><path d="M8 9l7 7"/>',
        "layers": '<path d="M12 3l9 5-9 5-9-5z"/><path d="M3 13l9 5 9-5"/>',
        "picker": '<path d="M14 4l6 6-9 9H5v-6z"/><path d="M12 6l6 6"/>',
        "palette": '<path d="M12 3a9 9 0 1 0 0 18c1.5 0 2-1 2-2s-1-2 0-3 3 1 5-1a9 9 0 0 0-7-12z"/>',
    },
}


def build_icons():
    n = 0
    for group, items in ICONS.items():
        d = os.path.join(OUT, "icons", group)
        os.makedirs(d, exist_ok=True)
        for name, body in items.items():
            svg = (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="24" height="24" fill="none" '
                   f'stroke="#e6e9ff" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">{body}</svg>\n')
            with open(os.path.join(d, f"{name}.svg"), "w", encoding="utf-8") as f:
                f.write(svg)
            n += 1
    print(f"icons: {n} svg")


# --------------------------------------------------------------------------- sounds
RATE = 44100
N = lambda f, t, d, wf="sine", g=0.4, to=None: dict(f=f, t=t, d=d, wf=wf, g=g, to=to)
RECIPES = {
    "startup": [N(392, 0, .5, g=.5), N(523.25, .12, .5, g=.5), N(659.25, .24, .6, g=.5), N(783.99, .36, .9, g=.5)],
    "shutdown": [N(659.25, 0, .4), N(523.25, .12, .4), N(392, .24, .7)],
    "click": [N(1200, 0, .04, "triangle", .35, 800)],
    "toggle": [N(600, 0, .05, "triangle"), N(900, .05, .06, "triangle")],
    "success": [N(659.25, 0, .15), N(880, .12, .35)],
    "error": [N(220, 0, .18, "saw", .25), N(165, .16, .3, "saw", .25)],
    "warning": [N(520, 0, .12, "square", .18), N(520, .18, .12, "square", .18)],
    "import": [N(440, 0, .12, to=660), N(660, .1, .2)],
    "export": [N(660, 0, .12, to=440), N(880, .12, .12), N(1100, .22, .3)],
    "notification": [N(988, 0, .1), N(1319, .1, .3)],
}


def osc(wf, ph):
    if wf == "sine":
        return math.sin(2 * math.pi * ph)
    if wf == "triangle":
        return 2 * abs(2 * (ph % 1) - 1) - 1
    if wf == "square":
        return 1.0 if (ph % 1) < .5 else -1.0
    return 2 * (ph % 1) - 1


def build_sounds():
    d = os.path.join(OUT, "sounds")
    os.makedirs(d, exist_ok=True)
    for name, notes in RECIPES.items():
        total = max(n["t"] + n["d"] for n in notes) + 0.08
        buf = [0.0] * int(total * RATE)
        for n in notes:
            start, length = int(n["t"] * RATE), int(n["d"] * RATE)
            ph = 0.0
            for i in range(length):
                p = i / max(1, length)
                f = n["f"] if not n["to"] else n["f"] * (n["to"] / n["f"]) ** p
                ph += f / RATE
                attack = min(1.0, i / (0.01 * RATE))
                env = attack * math.exp(-4.0 * p)
                if start + i < len(buf):
                    buf[start + i] += osc(n["wf"], ph) * n["g"] * env
        peak = max(1e-6, max(abs(v) for v in buf))
        scale = min(1.0, 0.85 / peak)
        with wave.open(os.path.join(d, f"{name}.wav"), "wb") as w:
            w.setnchannels(1)
            w.setsampwidth(2)
            w.setframerate(RATE)
            w.writeframes(b"".join(struct.pack("<h", int(max(-1, min(1, v * scale)) * 32767)) for v in buf))
    print(f"sounds: {len(RECIPES)} wav")


# --------------------------------------------------------------------------- themes / lut
THEMES = [
    ("glass", "Glassmorphism", "#0a0e22", "#1d1245", "22,28,58", "238,241,255", True),
    ("modern", "Modern", "#0f1115", "#14171d", "24,27,34", "236,239,244", False),
    ("midnight", "Midnight Glass", "#030615", "#08224a", "10,20,46", "226,238,255", True),
    ("studio", "Dark Studio", "#18181a", "#202023", "38,38,42", "230,230,234", False),
    ("black", "Pure Black", "#000000", "#000000", "14,14,14", "240,240,240", False),
    ("light", "Modern Light", "#e9ecf4", "#f6f7fb", "255,255,255", "22,26,38", False),
]


def build_themes():
    d = os.path.join(OUT, "themes")
    os.makedirs(d, exist_ok=True)
    for id_, name, b1, b2, panel, text, glass in THEMES:
        with open(os.path.join(d, f"{id_}.json"), "w", encoding="utf-8") as f:
            json.dump({"id": id_, "name": name, "background": [b1, b2], "panelRgb": panel, "textRgb": text,
                       "glassDefault": glass, "accent": "#5eead4"}, f, indent=2)
    print(f"themes: {len(THEMES)}")


def build_lut():
    d = os.path.join(OUT, "lut")
    os.makedirs(d, exist_ok=True)
    size = 17
    lines = ['TITLE "Identity"', f"LUT_3D_SIZE {size}"]
    for b in range(size):
        for g in range(size):
            for r in range(size):
                lines.append(f"{r/(size-1):.6f} {g/(size-1):.6f} {b/(size-1):.6f}")
    with open(os.path.join(d, "identity.cube"), "w") as f:
        f.write("\n".join(lines) + "\n")
    print("lut: identity.cube")


def build_placeholders():
    for sub in ("fonts", "animations", "presets", "brushes"):
        d = os.path.join(OUT, sub)
        os.makedirs(d, exist_ok=True)
        keep = os.path.join(d, "README.txt")
        if not os.listdir(d):
            open(keep, "w").write(f"LightWave Studio - {sub} directory (user content may be added here).\n")


if __name__ == "__main__":
    os.makedirs(OUT, exist_ok=True)
    build_branding()
    build_icons()
    build_sounds()
    build_themes()
    build_lut()
    build_placeholders()
    print("assets written to", OUT)
