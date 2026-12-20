import { useId } from "react";

/** Original LightWave mark: layered light waves inside a rounded glass tile. */
export function Logo({ size = 40, glow = false }: { size?: number; glow?: boolean }) {
  const id = useId().replace(/:/g, "");
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      role="img"
      aria-label="LightWave Studio logo"
      style={glow ? { filter: "drop-shadow(0 0 14px rgba(var(--lw-accent-rgb),.55))" } : undefined}
    >
      <defs>
        <linearGradient id={`g${id}`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="var(--lw-accent)" />
          <stop offset="1" stopColor="#8b5cf6" />
        </linearGradient>
        <linearGradient id={`t${id}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#1b2350" />
          <stop offset="1" stopColor="#0a0e22" />
        </linearGradient>
      </defs>
      <rect x="1.5" y="1.5" width="61" height="61" rx="16" fill={`url(#t${id})`} stroke={`url(#g${id})`} strokeOpacity=".6" strokeWidth="1.5" />
      <path d="M8 40c7-14 13-14 20 0s13 14 20 0 6-8 8-10" fill="none" stroke={`url(#g${id})`} strokeWidth="5" strokeLinecap="round" />
      <path d="M8 28c6-10 11-10 17 0s11 10 17 0 6-6 14-8" fill="none" stroke={`url(#g${id})`} strokeOpacity=".55" strokeWidth="3.2" strokeLinecap="round" />
      <path d="M10 50c5-6 9-6 14 0s9 6 14 0 8-5 16-3" fill="none" stroke={`url(#g${id})`} strokeOpacity=".3" strokeWidth="2.4" strokeLinecap="round" />
    </svg>
  );
}
