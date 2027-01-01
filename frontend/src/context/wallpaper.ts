import { createContext, useContext } from "react";
import type { CSSProperties } from "react";
import type { Wallpaper } from "../data/wallpapers";

export interface CustomWallpaperResult {
  ok: boolean;
  error?: string;
}

export interface WallpaperContextValue {
  wallpaperId: string;
  setWallpaperId: (id: string) => void;
  wallpaper: Wallpaper;
  customWallpapers: Wallpaper[];
  isLoadingCustom: boolean;
  addCustomWallpaper: (file: File) => Promise<CustomWallpaperResult>;
  removeCustomWallpaper: (id: string) => Promise<void>;
  frameStyle: CSSProperties;
}

export const WallpaperContext = createContext<WallpaperContextValue | null>(null);

export function useWallpaper(): WallpaperContextValue {
  const ctx = useContext(WallpaperContext);

  if (!ctx) {
    throw new Error("useWallpaper must be used within WallpaperProvider");
  }
  return ctx;
}
