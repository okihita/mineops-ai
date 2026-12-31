"use client";

import { useLayoutEffect, useSyncExternalStore } from "react";

type Theme = "light" | "dark";

const STORAGE_KEY = "mineops.theme";
const THEME_EVENT = "mineops:theme";

function getTheme(): Theme {
  if (typeof document === "undefined") return "light";
  return document.documentElement.classList.contains("dark") ? "dark" : "light";
}

function subscribe(callback: () => void) {
  const syncFromStorage = (event: StorageEvent) => {
    if (event.key !== STORAGE_KEY) return;
    document.documentElement.classList.toggle("dark", event.newValue === "dark");
    callback();
  };
  window.addEventListener(THEME_EVENT, callback);
  window.addEventListener("storage", syncFromStorage);
  return () => {
    window.removeEventListener(THEME_EVENT, callback);
    window.removeEventListener("storage", syncFromStorage);
  };
}

export default function ThemeToggle() {
  const theme = useSyncExternalStore(subscribe, getTheme, () => "light" as Theme);

  // React Strict Mode resets <html> attributes on its dev remount; re-apply the stored
  // theme before paint so the inline init script's class survives development.
  useLayoutEffect(() => {
    try {
      document.documentElement.classList.toggle(
        "dark",
        window.localStorage.getItem(STORAGE_KEY) === "dark"
      );
    } catch {
      // Storage unavailable; the inline init script already applied the DOM state.
    }
  }, []);

  function toggleTheme() {
    const next: Theme = theme === "dark" ? "light" : "dark";
    document.documentElement.classList.toggle("dark", next === "dark");
    try {
      window.localStorage.setItem(STORAGE_KEY, next);
    } catch {
      // Storage can be unavailable (e.g. private mode); the theme still applies for this session.
    }
    window.dispatchEvent(new Event(THEME_EVENT));
  }

  const nextLabel = theme === "light" ? "dark" : "light";

  return (
    <button
      type="button"
      onClick={toggleTheme}
      aria-label={`Switch to ${nextLabel} mode`}
      title={`Switch to ${nextLabel} mode`}
      className="rounded-md border border-zinc-300 bg-white px-3 py-2 text-xs font-medium text-zinc-700 hover:bg-zinc-100 cursor-pointer dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200 dark:hover:bg-zinc-700"
    >
      <span aria-hidden="true" className="mr-1">
        {theme === "light" ? "☾" : "☀"}
      </span>
      {theme === "light" ? "Dark" : "Light"}
    </button>
  );
}
