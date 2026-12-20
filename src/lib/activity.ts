import { loadJSON, saveJSON } from "./store";

export interface ActivityEvent {
  t: number;
  module: string;
  action: string;
}

const KEY = "lw.activity.v1";
const MAX = 2000;

export function logActivity(module: string, action: string) {
  const list = loadJSON<ActivityEvent[]>(KEY, []);
  list.push({ t: Date.now(), module, action });
  saveJSON(KEY, list.slice(-MAX));
}

export function readActivity(): ActivityEvent[] {
  return loadJSON<ActivityEvent[]>(KEY, []);
}

export function clearActivity() {
  localStorage.removeItem(KEY);
}
