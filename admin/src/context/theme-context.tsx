"use client";

import type React from "react";
import { createContext, useContext, useEffect, useState, useSyncExternalStore } from "react";

type ThemeMode = "light" | "dark" | "auto";
type ResolvedTheme = "light" | "dark";

type ThemeContextType = {
  theme: ResolvedTheme; // Resolved theme actually active ("light" or "dark")
  themeMode: ThemeMode; // The configured preference ("light", "dark", or "auto")
  setThemeMode: (mode: ThemeMode) => void;
  toggleTheme: () => void;
};

const ThemeContext = createContext<ThemeContextType | undefined>(undefined);

const systemThemeQuery = "(prefers-color-scheme: dark)";

function readThemeMode(): ThemeMode {
  try {
    const mode = localStorage.getItem("theme-mode") || localStorage.getItem("theme");
    return mode === "dark" || mode === "auto" ? mode : "light";
  } catch {
    return "light";
  }
}

function subscribeToStorage(onChange: () => void) {
  window.addEventListener("storage", onChange);
  return () => window.removeEventListener("storage", onChange);
}

function readSystemTheme() {
  return window.matchMedia(systemThemeQuery).matches;
}

function subscribeToSystemTheme(onChange: () => void) {
  const media = window.matchMedia(systemThemeQuery);
  media.addEventListener("change", onChange);
  return () => media.removeEventListener("change", onChange);
}

export const ThemeProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const [selectedMode, setThemeMode] = useState<ThemeMode>();
  const savedMode = useSyncExternalStore(subscribeToStorage, readThemeMode, () => null);
  const systemDark = useSyncExternalStore(subscribeToSystemTheme, readSystemTheme, () => false);
  const themeMode = selectedMode ?? savedMode ?? "light";
  const theme = themeMode === "auto" ? (systemDark ? "dark" : "light") : themeMode;
  const isInitialized = savedMode !== null;

  useEffect(() => {
    if (!isInitialized) return;
    document.documentElement.classList.toggle("dark", theme === "dark");
    document.documentElement.setAttribute("data-color-scheme", theme);
    try {
      localStorage.setItem("theme-mode", themeMode);
      localStorage.setItem("theme", theme);
    } catch {
      // Theme selection still works when the browser blocks storage.
    }
  }, [theme, themeMode, isInitialized]);

  const toggleTheme = () => setThemeMode(theme === "light" ? "dark" : "light");

  return (
    <ThemeContext.Provider
      value={{ theme, themeMode, setThemeMode, toggleTheme }}
    >
      {children}
    </ThemeContext.Provider>
  );
};

export const useTheme = () => {
  const context = useContext(ThemeContext);
  if (context === undefined) {
    throw new Error("useTheme must be used within a ThemeProvider");
  }
  return context;
};
