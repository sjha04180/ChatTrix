import { useEffect, useLayoutEffect, useState } from "react";
import type { Dispatch, ReactNode, SetStateAction } from "react";
import { DEFAULT_THEME_PRESET_ID, type ThemePresetId } from "../data/herouiThemePresets";
import {
  applyThemePresetToDocument,
  isValidThemePreset,
  ThemeContext,
  type ThemeMode,
} from "./theme";

const GLASS_STORAGE_KEY = "glass-mode";

function getSystemTheme(): ThemeMode {
  if (typeof window === "undefined") return "light";
  return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

function readStoredTheme(): ThemeMode | null {
  const theme = localStorage.getItem("theme");
  if (theme === "light" || theme === "dark") return theme;

  return null;
}

function applyDomTheme(theme: ThemeMode): void {
  const root = document.documentElement;
  root.classList.toggle("dark", theme === "dark");
  root.setAttribute("data-theme", theme === "dark" ? "dark" : "light");
}

function applyDomGlassMode(enabled: boolean): void {
  const root = document.documentElement;
  root.classList.toggle("glass-mode", enabled);
  root.setAttribute("data-glass", enabled ? "true" : "false");
}

function readStoredThemePreset(): ThemePresetId {
  const themePreset = localStorage.getItem("theme-preset");
  if (themePreset && isValidThemePreset(themePreset)) return themePreset;

  return DEFAULT_THEME_PRESET_ID;
}

function readStoredGlassMode(): boolean {
  const stored = localStorage.getItem(GLASS_STORAGE_KEY);
  if (stored === "true" || stored === "false") return stored === "true";
  return true;
}

interface ThemeProviderProps {
  children: ReactNode;
}

export function ThemeProvider({ children }: ThemeProviderProps) {
  const [theme, setThemeState] = useState<ThemeMode>(() => readStoredTheme() ?? getSystemTheme());
  const [themePreset, setThemePresetState] = useState<ThemePresetId>(readStoredThemePreset);
  const [isGlassMode, setGlassModeState] = useState<boolean>(readStoredGlassMode);

  // this applies light/dark mode
  useLayoutEffect(() => {
    applyDomTheme(theme);
  }, [theme]);

  // this applies the theme preset, like sky, spotify, etc.
  useLayoutEffect(() => {
    applyThemePresetToDocument(themePreset);
  }, [themePreset]);

  // this applies Liquid Glass / transparency mode
  useLayoutEffect(() => {
    applyDomGlassMode(isGlassMode);
  }, [isGlassMode]);

  // this stores the theme, theme preset, and Liquid Glass preference in local storage
  useEffect(() => {
    localStorage.setItem("theme", theme);
    localStorage.setItem("theme-preset", themePreset);
    localStorage.setItem(GLASS_STORAGE_KEY, String(isGlassMode));
  }, [theme, themePreset, isGlassMode]);

  const setTheme: Dispatch<SetStateAction<ThemeMode>> = (next) => setThemeState(next);

  const toggleTheme = (): void => {
    setThemeState((t) => (t === "dark" ? "light" : "dark"));
  };

  const setThemePreset: Dispatch<SetStateAction<ThemePresetId>> = (next) => {
    setThemePresetState((prev) => {
      const resolved = typeof next === "function" ? next(prev) : next;
      return isValidThemePreset(resolved) ? resolved : DEFAULT_THEME_PRESET_ID;
    });
  };

  const setGlassMode: Dispatch<SetStateAction<boolean>> = (next) => setGlassModeState(next);

  const toggleGlassMode = (): void => {
    setGlassModeState((prev) => !prev);
  };

  const value = {
    theme,
    setTheme,
    toggleTheme,
    themePreset,
    setThemePreset,
    isGlassMode,
    setGlassMode,
    toggleGlassMode,
  };

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}
