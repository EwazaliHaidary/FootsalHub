import { Moon, Sun } from "lucide-react";
import { createContext, useContext, useEffect, useState } from "react";
import { androidClient } from "./platform";

const ThemeContext = createContext(null);
const storageKey = "footsalhub-theme";
const mediaQuery = "(prefers-color-scheme: dark)";

function initialTheme() {
  try {
    const stored = localStorage.getItem(storageKey);
    if (stored === "dark" || stored === "light") return stored;
  } catch { /* Local storage may be unavailable in a private preview. */ }
  return window.matchMedia?.(mediaQuery).matches ? "dark" : "light";
}

export function AndroidThemeProvider({ children }) {
  const [theme, setTheme] = useState(() => androidClient ? initialTheme() : "light");
  useEffect(() => {
    if (!androidClient) return;
    document.documentElement.dataset.fhTheme = theme;
    const syncAndroidBars = () => {
      if (window.__footAndroid === true) window.prompt(`fh-theme:${theme}`, "");
    };
    syncAndroidBars();
    window.addEventListener("fh-android-ready", syncAndroidBars);
    return () => window.removeEventListener("fh-android-ready", syncAndroidBars);
  }, [theme]);
  const toggle = () => {
    const next = theme === "dark" ? "light" : "dark";
    try { localStorage.setItem(storageKey, next); } catch { /* Theme still works for this session. */ }
    setTheme(next);
  };
  return <ThemeContext.Provider value={{ theme, toggle }}>{children}</ThemeContext.Provider>;
}

export function ThemeButton() {
  const { theme, toggle } = useContext(ThemeContext);
  const dark = theme === "dark";
  const Icon = dark ? Sun : Moon;
  const label = dark ? "فعال‌کردن حالت روز" : "فعال‌کردن حالت شب";
  return <button type="button" onClick={toggle} className="app-theme-toggle" aria-label={label} title={label}>
    <Icon size={19} aria-hidden="true" />
  </button>;
}
