import { loadJSON, saveJSON, createStore } from "./store";
import { uid } from "./util";

export interface Profile {
  id: string;
  name: string;
  color: string;
  salt?: string; // base64
  hash?: string; // base64 PBKDF2-SHA256
  iterations?: number;
  created: number;
}

const KEY = "lw.profiles.v1";
const REMEMBER = "lw.remember.v1";
const ITER = 210_000;

export const GUEST: Profile = { id: "guest", name: "Guest", color: "#94a3b8", created: 0 };

export const sessionStore = createStore<{ profile: Profile | null }>({ profile: null });

export const listProfiles = () => loadJSON<Profile[]>(KEY, []);
export const getRemembered = (): string | null => localStorage.getItem(REMEMBER);
export const setRemembered = (id: string | null) => (id ? localStorage.setItem(REMEMBER, id) : localStorage.removeItem(REMEMBER));

const b64 = (b: ArrayBuffer | Uint8Array) => btoa(String.fromCharCode(...new Uint8Array(b instanceof Uint8Array ? b : new Uint8Array(b))));
const unb64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

async function derive(password: string, salt: Uint8Array, iterations: number): Promise<ArrayBuffer> {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(password), "PBKDF2", false, ["deriveBits"]);
  return crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt: salt as BufferSource, iterations }, key, 256);
}

export async function createProfile(name: string, color: string, password?: string): Promise<Profile> {
  const p: Profile = { id: uid(), name: name.trim(), color, created: Date.now() };
  if (password) {
    const salt = crypto.getRandomValues(new Uint8Array(16));
    p.salt = b64(salt);
    p.iterations = ITER;
    p.hash = b64(await derive(password, salt, ITER));
  }
  saveJSON(KEY, [...listProfiles(), p]);
  return p;
}

export async function verifyPassword(p: Profile, password: string): Promise<boolean> {
  if (!p.hash || !p.salt) return true;
  const h = new Uint8Array(await derive(password, unb64(p.salt), p.iterations ?? ITER));
  const exp = unb64(p.hash);
  if (h.length !== exp.length) return false;
  let diff = 0;
  for (let i = 0; i < h.length; i++) diff |= h[i] ^ exp[i];
  return diff === 0;
}

export function deleteProfile(id: string) {
  saveJSON(KEY, listProfiles().filter((p) => p.id !== id));
  if (getRemembered() === id) setRemembered(null);
}
