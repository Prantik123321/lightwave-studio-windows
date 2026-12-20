import { useEffect, useState } from "react";
import { ExternalLink, MessageSquare, RefreshCw, WifiOff } from "lucide-react";
import { Btn, Empty, PageHeader, Spinner } from "../components/ui";
import { loadJSON, saveJSON } from "../lib/store";
import { timeAgo } from "../lib/util";
import { notify } from "../lib/toast";
import { logActivity } from "../lib/activity";

interface Story { id: number; title: string; url?: string; by: string; score: number; descendants?: number; time: number }
const KEY = "lw.news.v1";
const FEEDS = [["topstories", "Top"], ["newstories", "New"], ["beststories", "Best"], ["showstories", "Show"]] as const;

export default function News() {
  const cache = loadJSON<{ at: number; feed: string; stories: Story[] } | null>(KEY, null);
  const [feed, setFeed] = useState<string>(cache?.feed ?? "topstories");
  const [stories, setStories] = useState<Story[]>(cache?.stories ?? []);
  const [at, setAt] = useState<number | null>(cache?.at ?? null);
  const [busy, setBusy] = useState(false);

  async function load(f = feed) {
    setBusy(true);
    try {
      const ids: number[] = await (await fetch(`https://hacker-news.firebaseio.com/v0/${f}.json`)).json();
      const items = await Promise.all(ids.slice(0, 24).map((id) => fetch(`https://hacker-news.firebaseio.com/v0/item/${id}.json`).then((r) => r.json())));
      const s = items.filter((x): x is Story => !!x && !!x.title);
      setStories(s); setAt(Date.now()); saveJSON(KEY, { at: Date.now(), feed: f, stories: s });
      logActivity("News Reader", `refresh ${f}`);
    } catch { notify("warning", "Couldn't reach the news service", stories.length ? "Showing cached stories." : "Check your internet connection."); }
    setBusy(false);
  }
  useEffect(() => { if (navigator.onLine && (!at || Date.now() - at > 300000)) void load(); }, []);

  return (
    <div>
      <PageHeader title="News Reader" subtitle="Technology headlines from the public Hacker News API, cached for offline reading."
        actions={<Btn onClick={() => load()} disabled={busy}>{busy ? <Spinner size={15} /> : <RefreshCw size={15} />} Refresh</Btn>} />
      <div className="mb-4 flex gap-2">{FEEDS.map(([k, n]) => <Btn key={k} on={feed === k} onClick={() => { setFeed(k); void load(k); }}>{n}</Btn>)}{at && <span className="lw-muted ml-auto self-center text-xs">Updated {timeAgo(at)}</span>}</div>
      {stories.length === 0 ? (
        <div className="lw-panel"><Empty icon={busy ? <Spinner size={30} /> : <WifiOff size={30} />} title={busy ? "Loading stories…" : "No stories cached"} body="Connect to the internet and press Refresh." /></div>
      ) : (
        <ul className="grid gap-3 md:grid-cols-2">
          {stories.map((s, i) => (
            <li key={s.id} className="lw-panel lw-card-hover a-rise p-4" style={{ animationDelay: `${Math.min(i, 10) * 30}ms` }}>
              <a href={s.url ?? `https://news.ycombinator.com/item?id=${s.id}`} target="_blank" rel="noreferrer" className="flex items-start gap-2 font-medium leading-snug hover:text-[var(--lw-accent)]">{s.title}<ExternalLink size={13} className="mt-1 shrink-0 opacity-60" /></a>
              <div className="lw-muted mt-2 flex flex-wrap gap-3 text-xs">
                <span>▲ {s.score}</span><span>{s.by}</span>{s.url && <span>{new URL(s.url).hostname.replace("www.", "")}</span>}<span>{timeAgo(s.time * 1000)}</span>
                <a className="flex items-center gap-1 hover:text-[var(--lw-accent)]" href={`https://news.ycombinator.com/item?id=${s.id}`} target="_blank" rel="noreferrer"><MessageSquare size={11} /> {s.descendants ?? 0}</a>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
