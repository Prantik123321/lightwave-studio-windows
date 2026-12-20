import { useEffect } from "react";
import { Login } from "./components/Login";
import { Shell } from "./components/Shell";
import { applyTheme, settingsStore } from "./lib/theme";
import { sessionStore } from "./lib/profiles";

applyTheme(settingsStore.get());

export default function App() {
  const settings = settingsStore.use();
  const { profile } = sessionStore.use();

  useEffect(() => {
    applyTheme(settings);
  }, [settings]);

  return profile ? <Shell key={profile.id} /> : <Login />;
}
