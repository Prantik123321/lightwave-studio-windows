import { useEffect, useState } from "react";
import { CloudOff, Search } from "lucide-react";
import { Btn, Empty, PageHeader, Spinner } from "../components/ui";
import { loadJSON, saveJSON } from "../lib/store";
import { notify } from "../lib/toast";
import { logActivity } from "../lib/activity";

interface Place { name: string; country?: string; latitude: number; longitude: number }
interface Forecast {
  place: Place; fetched: number;
  current: { temperature_2m: number; apparent_temperature: number; relative_humidity_2m: number; wind_speed_10m: number; weather_code: number };
  daily: { time: string[]; weather_code: number[]; temperature_2m_max: number[]; temperature_2m_min: number[] };
}
const KEY = "lw.weather.v1";

const WMO: Record<number, [string, string]> = {
  0: ["Clear sky", "☀️"], 1: ["Mostly clear", "🌤️"], 2: ["Partly cloudy", "⛅"], 3: ["Overcast", "☁️"], 45: ["Fog", "🌫️"], 48: ["Rime fog", "🌫️"],
  51: ["Light drizzle", "🌦️"], 53: ["Drizzle", "🌦️"], 55: ["Heavy drizzle", "🌧️"], 61: ["Light rain", "🌧️"], 63: ["Rain", "🌧️"], 65: ["Heavy rain", "🌧️"],
  71: ["Light snow", "🌨️"], 73: ["Snow", "❄️"], 75: ["Heavy snow", "❄️"], 80: ["Rain showers", "🌦️"], 81: ["Rain showers", "🌧️"], 82: ["Violent showers", "⛈️"],
  95: ["Thunderstorm", "⛈️"], 96: ["Thunderstorm, hail", "⛈️"], 99: ["Severe thunderstorm", "⛈️"],
};
const wmo = (c: number) => WMO[c] ?? WMO[Object.keys(WMO).map(Number).reverse().find((k) => k <= c) ?? 0];

export default function Weather() {
  const [data, setData] = useState<Forecast | null>(() => loadJSON<Forecast | null>(KEY, null));
  const [q, setQ] = useState("");
  const [results, setResults] = useState<Place[]>([]);
  const [busy, setBusy] = useState(false);
  const [unit, setUnit] = useState<"C" | "F">("C");
  const offline = !navigator.onLine;

  async function load(place: Place) {
    setBusy(true);
    try {
      const r = await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${place.latitude}&longitude=${place.longitude}&current=temperature_2m,relative_humidity_2m,apparent_temperature,weather_code,wind_speed_10m&daily=weather_code,temperature_2m_max,temperature_2m_min&timezone=auto`);
      if (!r.ok) throw new Error(`Service returned ${r.status}`);
      const j = await r.json();
      const f: Forecast = { place, fetched: Date.now(), current: j.current, daily: j.daily };
      setData(f); saveJSON(KEY, f); setResults([]); setQ("");
      logActivity("Weather", "fetch");
    } catch (e) { notify("error", "Couldn't load the forecast", (e as Error).message + (data ? " — showing cached data." : "")); }
    setBusy(false);
  }
  async function search() {
    if (!q.trim()) return;
    setBusy(true);
    try {
      const r = await fetch(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(q)}&count=6`);
      const j = await r.json();
      setResults(j.results ?? []);
      if (!j.results?.length) notify("warning", "No places found");
    } catch { notify("error", "Search needs an internet connection"); }
    setBusy(false);
  }
  useEffect(() => { if (data && navigator.onLine && Date.now() - data.fetched > 600000) void load(data.place); }, []);

  const t = (v: number) => Math.round(unit === "C" ? v : v * 1.8 + 32) + "°";
  return (
    <div>
      <PageHeader title="Weather Dashboard" subtitle="Live forecast from Open-Meteo (no account or API key). The last result is cached for offline viewing."
        actions={<Btn onClick={() => setUnit(unit === "C" ? "F" : "C")}>°{unit}</Btn>} />
      <div className="lw-panel mb-4 p-4">
        <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); void search(); }}>
          <div className="relative flex-1"><Search size={14} className="lw-muted absolute left-3 top-3" /><input className="lw-input !pl-8" placeholder="Search a city…" value={q} onChange={(e) => setQ(e.target.value)} /></div>
          <Btn primary type="submit" disabled={busy || offline}>{busy ? <Spinner size={15} /> : "Search"}</Btn>
        </form>
        {offline && <div className="mt-2 flex items-center gap-2 text-xs text-amber-400"><CloudOff size={14} /> You're offline — searching is unavailable.</div>}
        {results.length > 0 && <ul className="a-fade mt-3 divide-y divide-[var(--lw-border)] text-sm">{results.map((p, i) => <li key={i}><button className="w-full py-2 text-left hover:text-[var(--lw-accent)]" onClick={() => void load(p)}>{p.name}{p.country ? `, ${p.country}` : ""}</button></li>)}</ul>}
      </div>
      {!data ? <div className="lw-panel"><Empty icon={<CloudOff size={30} />} title="No location selected" body="Search for a city to see its forecast." /></div> : (
        <div className="a-fade space-y-4">
          <div className="lw-panel flex flex-wrap items-center justify-between gap-6 p-6">
            <div><div className="text-sm">{data.place.name}{data.place.country ? `, ${data.place.country}` : ""}</div><div className="text-6xl font-light lw-text-grad">{t(data.current.temperature_2m)}</div><div className="lw-muted">{wmo(data.current.weather_code)[0]} · feels like {t(data.current.apparent_temperature)}</div></div>
            <div className="text-7xl">{wmo(data.current.weather_code)[1]}</div>
            <div className="lw-muted space-y-1 text-sm"><div>Humidity {data.current.relative_humidity_2m}%</div><div>Wind {data.current.wind_speed_10m} km/h</div><div className="text-xs">Updated {new Date(data.fetched).toLocaleTimeString()}</div></div>
          </div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-7">
            {data.daily.time.map((d, i) => (
              <div key={d} className="lw-panel p-3 text-center">
                <div className="lw-muted text-xs">{new Date(d + "T12:00").toLocaleDateString(undefined, { weekday: "short" })}</div>
                <div className="my-1 text-2xl">{wmo(data.daily.weather_code[i])[1]}</div>
                <div className="text-sm">{t(data.daily.temperature_2m_max[i])} <span className="lw-muted">{t(data.daily.temperature_2m_min[i])}</span></div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
