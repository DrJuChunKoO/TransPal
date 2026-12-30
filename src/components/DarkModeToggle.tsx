import { useState, useEffect } from "react";
import LucideMoon from "~icons/lucide/moon";
import LucideSun from "~icons/lucide/sun";

type Theme = "light" | "dark";

/** Values of `--background`, for the browser's own toolbar. */
const THEME_COLORS: Record<Theme, string> = {
  light: "#ffffff",
  dark: "#0c0a09",
};

function readTheme(): Theme {
  let saved: string | null = null;
  try {
    saved = localStorage.getItem("theme");
  } catch {
    // Storage can be blocked; follow the system then.
  }
  if (saved === "light" || saved === "dark") return saved;
  return window.matchMedia("(prefers-color-scheme: dark)").matches
    ? "dark"
    : "light";
}

function applyTheme(theme: Theme) {
  document.documentElement.classList.toggle("dark", theme === "dark");
  document
    .querySelector('meta[name="theme-color"]#theme-color-dynamic')
    ?.setAttribute("content", THEME_COLORS[theme]);
}

const BUTTON_CLASS =
  "halo text-muted-foreground hover:text-foreground flex size-11 cursor-pointer touch-manipulation items-center justify-center rounded-full transition-colors";

export default function DarkModeToggle() {
  // Unknown until mounted, because the server cannot see the preference.
  const [theme, setTheme] = useState<Theme | null>(null);

  useEffect(() => {
    const initial = readTheme();
    setTheme(initial);
    applyTheme(initial);
  }, []);

  const toggle = () => {
    const next = theme === "dark" ? "light" : "dark";
    setTheme(next);
    applyTheme(next);
    localStorage.setItem("theme", next);
  };

  const label = `切換至${theme === "dark" ? "淺色" : "深色"}模式`;
  return (
    <button
      type="button"
      onClick={toggle}
      className={BUTTON_CLASS}
      aria-label={label}
      title={label}
    >
      {/* The class on <html> is set before the first paint, so CSS picks. */}
      <LucideSun className="size-5 dark:hidden" />
      <LucideMoon className="hidden size-5 dark:block" />
    </button>
  );
}
