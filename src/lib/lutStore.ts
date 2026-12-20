import { createStore, saveJSON } from "./store";
import { parseCube, type Cube } from "./cube";
import { uid } from "./util";

export interface SavedLut {
  id: string;
  name: string;
  size: number;
  text: string;
  added: number;
}

const KEY = "lw.luts.v1";
export const lutStore = createStore<{ luts: SavedLut[] }>({ luts: [] }, KEY);
const cache = new Map<string, Cube>();

export function getCube(id: string | null): Cube | null {
  if (!id) return null;
  const hit = cache.get(id);
  if (hit) return hit;
  const l = lutStore.get().luts.find((x) => x.id === id);
  if (!l) return null;
  try {
    const c = parseCube(l.text, l.name);
    cache.set(id, c);
    return c;
  } catch {
    return null;
  }
}

export function addLut(name: string, text: string): SavedLut {
  const cube = parseCube(text, name); // validates
  const lut: SavedLut = { id: uid(), name: name || cube.title, size: cube.size, text, added: Date.now() };
  const next = [...lutStore.get().luts, lut];
  if (!saveJSON(KEY, next)) throw new Error("Local storage is full — delete some LUTs first.");
  lutStore.set({ luts: next });
  cache.set(lut.id, cube);
  return lut;
}

export function removeLut(id: string) {
  cache.delete(id);
  lutStore.set({ luts: lutStore.get().luts.filter((l) => l.id !== id) });
}
