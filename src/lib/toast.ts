import { createStore } from "./store";
import { play } from "./sound";

export type ToastKind = "info" | "success" | "error" | "warning";
export interface Toast {
  id: number;
  kind: ToastKind;
  title: string;
  body?: string;
  t: number;
}

interface State {
  toasts: Toast[];
  history: Toast[];
}

export const toastStore = createStore<State>({ toasts: [], history: [] });
let seq = 1;

export function notify(kind: ToastKind, title: string, body?: string) {
  const toast: Toast = { id: seq++, kind, title, body, t: Date.now() };
  toastStore.set((s) => ({ toasts: [...s.toasts, toast], history: [toast, ...s.history].slice(0, 50) }));
  play(kind === "info" ? "notification" : kind);
  setTimeout(() => dismiss(toast.id), kind === "error" ? 7000 : 4200);
}

export function dismiss(id: number) {
  toastStore.set((s) => ({ ...s, toasts: s.toasts.filter((t) => t.id !== id) }));
}
