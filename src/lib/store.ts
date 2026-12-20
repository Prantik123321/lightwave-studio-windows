import { useSyncExternalStore } from "react";

/** Tiny observable store with optional localStorage persistence. */
export function createStore<T extends object>(initial: T, persistKey?: string) {
  let state: T = initial;
  const subs = new Set<() => void>();
  if (persistKey) {
    try {
      const raw = localStorage.getItem(persistKey);
      if (raw) state = { ...initial, ...JSON.parse(raw) };
    } catch {
      /* ignore corrupt data */
    }
  }
  const get = () => state;
  const subscribe = (f: () => void) => {
    subs.add(f);
    return () => {
      subs.delete(f);
    };
  };
  const set = (patch: Partial<T> | ((s: T) => T)) => {
    state = typeof patch === "function" ? patch(state) : { ...state, ...patch };
    if (persistKey) {
      try {
        localStorage.setItem(persistKey, JSON.stringify(state));
      } catch {
        /* quota */
      }
    }
    subs.forEach((f) => f());
  };
  const use = () => useSyncExternalStore(subscribe, get);
  return { get, set, subscribe, use };
}

export function loadJSON<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

export function saveJSON(key: string, value: unknown): boolean {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}
