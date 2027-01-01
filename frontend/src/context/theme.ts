import { createContext, useContext } from "react";
import type { Dispatch, SetStateAction } from "react";
import {
  DEFAULT_THEME_PRESET_ID,
  HERO_UI_THEME_PRESETS,
  type ThemePresetId,
} from "../data/herouiThemePresets";

export type ThemeMode = "light" | "dark";

export interface ThemeContextValue {
  theme: ThemeMode;
  setTheme: Dispatch<SetStateAction<ThemeMode>>;
  toggleTheme: () => void;
  themePreset: ThemePresetId;
  setThemePreset: Dispatch<SetStateAction<ThemePresetId>>;
  isGlassMode: boolean;
  setGlassMode: Dispatch<SetStateAction<boolean>>;
  toggleGlassMode: () => void;
}

export const ThemeContext = createContext<ThemeContextValue | null>(null);

const PRESET_IDS = new Set<string>(HERO_UI_THEME_PRESETS.map((p) => p.id));

export function isValidThemePreset(presetId: string): presetId is ThemePresetId {
  return PRESET_IDS.has(presetId);
}

/** apply preset to `<html>` immediately so `--accent` updates before paint. */
export function applyThemePresetToDocument(presetId: string): void {
  const id = isValidThemePreset(presetId) ? presetId : DEFAULT_THEME_PRESET_ID;
  document.documentElement.setAttribute("data-theme-preset", id);
}

export function useTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) {
    throw new Error("useTheme must be used within ThemeProvider");
  }
  return ctx;
}
