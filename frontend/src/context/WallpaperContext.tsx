import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";
import {
  frameStyleFromUrl,
  getWallpaperById,
  WALLPAPERS,
  type Wallpaper,
} from "../data/wallpapers";
import {
  deleteCustomWallpaper,
  listCustomWallpapers,
  saveCustomWallpaper,
  validateWallpaperFile,
} from "../lib/wallpaperStorage";
import { WallpaperContext, type CustomWallpaperResult } from "./wallpaper";

const STORAGE_KEY = "chat-wallpaper-id";
const DEFAULT_WALLPAPER_ID = WALLPAPERS[0].id;

function readStoredWallpaperId(): string {
  const wallpaperId = localStorage.getItem(STORAGE_KEY);
  if (wallpaperId) return wallpaperId;

  return DEFAULT_WALLPAPER_ID;
}

interface WallpaperProviderProps {
  children: ReactNode;
}

export function WallpaperProvider({ children }: WallpaperProviderProps) {
  const [wallpaperId, setWallpaperIdState] = useState<string>(readStoredWallpaperId);
  const [customWallpapers, setCustomWallpapers] = useState<Wallpaper[]>([]);
  const [isLoadingCustom, setIsLoadingCustom] = useState<boolean>(true);
  const objectUrlsRef = useRef<Map<string, string>>(new Map());

  // Load saved custom wallpapers from IndexedDB on mount and clean up object URLs on unmount.
  useEffect(() => {
    let cancelled = false;
    const urlMap = objectUrlsRef.current;

    listCustomWallpapers()
      .then((records) => {
        if (cancelled) return;

        const mapped: Wallpaper[] = records.map((record) => {
          const url = URL.createObjectURL(record.blob);
          urlMap.set(record.id, url);
          return {
            id: record.id,
            category: "custom",
            label: record.label,
            url,
          };
        });

        setCustomWallpapers(mapped);

        // If the stored ID pointed to a custom wallpaper that no longer exists, fall back cleanly.
        setWallpaperIdState((current) => {
          if (!current.startsWith("custom-")) return current;
          return mapped.some((w) => w.id === current) ? current : DEFAULT_WALLPAPER_ID;
        });
      })
      .catch((error) => {
        console.error("Failed to load custom wallpapers from IndexedDB:", error);
      })
      .finally(() => {
        if (!cancelled) setIsLoadingCustom(false);
      });

    return () => {
      cancelled = true;
      urlMap.forEach((url) => URL.revokeObjectURL(url));
      urlMap.clear();
    };
  }, []);

  // Persist selected wallpaper ID locally.
  useEffect(() => {
    if (isLoadingCustom && wallpaperId.startsWith("custom-")) return;
    localStorage.setItem(STORAGE_KEY, wallpaperId);
  }, [wallpaperId, isLoadingCustom]);

  const setWallpaperId = useCallback((id: string): void => {
    setWallpaperIdState(id);
  }, []);

  const addCustomWallpaper = useCallback(async (file: File): Promise<CustomWallpaperResult> => {
    const validationError = validateWallpaperFile(file);
    if (validationError) {
      return { ok: false, error: validationError };
    }

    try {
      const record = await saveCustomWallpaper(file);
      const url = URL.createObjectURL(record.blob);
      objectUrlsRef.current.set(record.id, url);

      const newWallpaper: Wallpaper = {
        id: record.id,
        category: "custom",
        label: record.label,
        url,
      };

      setCustomWallpapers((prev) => [newWallpaper, ...prev]);
      setWallpaperIdState(newWallpaper.id);
      return { ok: true };
    } catch (error) {
      console.error("Failed to save custom wallpaper:", error);
      return {
        ok: false,
        error: "Could not save this image locally. Please try another file.",
      };
    }
  }, []);

  const removeCustomWallpaper = useCallback(async (id: string): Promise<void> => {
    try {
      await deleteCustomWallpaper(id);
    } catch (error) {
      console.error("Failed to remove custom wallpaper:", error);
      throw error;
    }

    const url = objectUrlsRef.current.get(id);
    if (url) {
      URL.revokeObjectURL(url);
      objectUrlsRef.current.delete(id);
    }

    setCustomWallpapers((prev) => prev.filter((w) => w.id !== id));
    setWallpaperIdState((current) => (current === id ? DEFAULT_WALLPAPER_ID : current));
  }, []);

  const wallpaper = useMemo<Wallpaper>(() => {
    const customMatch = customWallpapers.find((w) => w.id === wallpaperId);
    if (customMatch) return customMatch;
    return getWallpaperById(wallpaperId);
  }, [customWallpapers, wallpaperId]);

  const frameStyle = useMemo(() => frameStyleFromUrl(wallpaper.url), [wallpaper.url]);

  const value = useMemo(
    () => ({
      wallpaperId,
      setWallpaperId,
      wallpaper,
      customWallpapers,
      isLoadingCustom,
      addCustomWallpaper,
      removeCustomWallpaper,
      frameStyle,
    }),
    [
      wallpaperId,
      setWallpaperId,
      wallpaper,
      customWallpapers,
      isLoadingCustom,
      addCustomWallpaper,
      removeCustomWallpaper,
      frameStyle,
    ],
  );

  return <WallpaperContext.Provider value={value}>{children}</WallpaperContext.Provider>;
}
