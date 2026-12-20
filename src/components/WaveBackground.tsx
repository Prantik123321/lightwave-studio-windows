import { useEffect, useRef } from "react";
import { settingsStore, hexToRgb } from "../lib/theme";

/**
 * Animated light waves + particles on a single canvas.
 * - pauses when the tab is hidden
 * - 30fps + fewer layers in "reduced" mode, single static frame in "off" mode
 */
export function WaveBackground({ intensity = 1 }: { intensity?: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const s = settingsStore.use();

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const reduced = s.anim === "reduced";
    const still = s.anim === "off";
    const waves = reduced ? 3 : 5;
    const particleCount = still ? 0 : reduced ? 18 : 48;
    const [ar, ag, ab] = hexToRgb(s.accent);
    let w = 0, h = 0, raf = 0, last = 0;
    const dpr = Math.min(window.devicePixelRatio || 1, reduced ? 1 : 1.5);
    const parts = Array.from({ length: particleCount }, () => ({
      x: Math.random(), y: Math.random(), r: Math.random() * 1.6 + 0.4, v: Math.random() * 0.00006 + 0.00001, a: Math.random() * 0.5 + 0.15,
    }));

    const resize = () => {
      w = canvas.clientWidth; h = canvas.clientHeight;
      canvas.width = Math.floor(w * dpr); canvas.height = Math.floor(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener("resize", resize);

    const draw = (t: number) => {
      ctx.clearRect(0, 0, w, h);
      ctx.globalCompositeOperation = "lighter";
      for (let i = 0; i < waves; i++) {
        const p = i / waves;
        const base = h * (0.35 + p * 0.45);
        const amp = (38 + i * 16) * intensity;
        const freq = 0.0016 + i * 0.0004;
        const speed = (0.00035 + i * 0.00012) * (i % 2 ? -1 : 1);
        const grad = ctx.createLinearGradient(0, 0, w, 0);
        grad.addColorStop(0, `rgba(${ar},${ag},${ab},0)`);
        grad.addColorStop(0.35, `rgba(${ar},${ag},${ab},${0.35 - p * 0.18})`);
        grad.addColorStop(0.7, `rgba(139,92,246,${0.32 - p * 0.16})`);
        grad.addColorStop(1, "rgba(139,92,246,0)");
        ctx.strokeStyle = grad;
        ctx.lineWidth = 1.4 + (waves - i) * 0.5;
        ctx.shadowColor = `rgba(${ar},${ag},${ab},0.5)`;
        ctx.shadowBlur = reduced ? 0 : 12;
        ctx.beginPath();
        for (let x = 0; x <= w; x += 8) {
          const y = base + Math.sin(x * freq + t * speed + i) * amp + Math.sin(x * freq * 2.3 - t * speed * 1.4) * amp * 0.35;
          x === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
        }
        ctx.stroke();
      }
      ctx.shadowBlur = 0;
      for (const q of parts) {
        q.y -= q.v * 16; if (q.y < 0) { q.y = 1; q.x = Math.random(); }
        ctx.fillStyle = `rgba(255,255,255,${q.a * 0.6})`;
        ctx.beginPath(); ctx.arc(q.x * w, q.y * h, q.r, 0, 6.283); ctx.fill();
      }
      ctx.globalCompositeOperation = "source-over";
    };

    const loop = (t: number) => {
      raf = requestAnimationFrame(loop);
      if (document.hidden) return;
      if (reduced && t - last < 33) return;
      last = t;
      draw(t);
    };
    if (still) draw(2000);
    else raf = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", resize);
    };
  }, [s.anim, s.accent, intensity]);

  return <canvas ref={ref} className="absolute inset-0 h-full w-full" aria-hidden />;
}
