import { createStore } from "./store";
import { logActivity } from "./activity";

export const navStore = createStore<{ page: string }>({ page: "home" });

let last = "";
navStore.subscribe(() => {
  const p = navStore.get().page;
  if (p !== last) {
    last = p;
    if (p !== "home" && p !== "settings" && p !== "windows") logActivity(p, "open");
  }
});
