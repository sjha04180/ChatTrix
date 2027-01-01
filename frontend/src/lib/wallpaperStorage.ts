const DB_NAME = "chattrix-wallpapers";
const DB_VERSION = 1;
const STORE_NAME = "custom-wallpapers";

export const ACCEPTED_WALLPAPER_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
] as const;

export const ACCEPTED_WALLPAPER_EXTENSIONS = [".jpg", ".jpeg", ".png", ".webp"] as const;

/** 10 MB per custom wallpaper — plenty for high-res desktop backgrounds. */
export const MAX_WALLPAPER_SIZE_BYTES = 10 * 1024 * 1024;

export interface StoredCustomWallpaper {
  id: string;
  label: string;
  mimeType: string;
  size: number;
  createdAt: number;
  blob: Blob;
}

export function validateWallpaperFile(file: File): string | null {
  const nameLower = file.name.toLowerCase();
  const hasValidType = ACCEPTED_WALLPAPER_TYPES.includes(
    file.type as (typeof ACCEPTED_WALLPAPER_TYPES)[number],
  );
  const hasValidExt = ACCEPTED_WALLPAPER_EXTENSIONS.some((ext) => nameLower.endsWith(ext));

  if (!hasValidType && !hasValidExt) {
    return "Please choose a JPG, JPEG, PNG, or WEBP image.";
  }

  if (file.size === 0) {
    return "The selected file appears to be empty.";
  }

  if (file.size > MAX_WALLPAPER_SIZE_BYTES) {
    return "Image is too large. Maximum size is 10 MB.";
  }

  return null;
}

function formatWallpaperLabel(filename: string): string {
  const withoutExt = filename.replace(/\.[^/.]+$/, "");
  const cleaned = withoutExt.replace(/[_-]+/g, " ").trim();
  if (!cleaned) return "Custom Wallpaper";
  return cleaned.length > 28 ? `${cleaned.slice(0, 25)}...` : cleaned;
}

function openWallpaperDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") {
      reject(new Error("IndexedDB is not supported in this browser."));
      return;
    }

    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        const store = db.createObjectStore(STORE_NAME, { keyPath: "id" });
        store.createIndex("createdAt", "createdAt", { unique: false });
      }
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("Failed to open wallpaper storage."));
  });
}

export async function listCustomWallpapers(): Promise<StoredCustomWallpaper[]> {
  const db = await openWallpaperDB();
  try {
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readonly");
      const store = tx.objectStore(STORE_NAME);
      const request = store.getAll();

      request.onsuccess = () => {
        const records = (request.result as StoredCustomWallpaper[]) ?? [];
        records.sort((a, b) => b.createdAt - a.createdAt);
        resolve(records);
      };
      request.onerror = () =>
        reject(request.error ?? new Error("Failed to load custom wallpapers."));
    });
  } finally {
    db.close();
  }
}

export async function saveCustomWallpaper(file: File): Promise<StoredCustomWallpaper> {
  const db = await openWallpaperDB();
  const id = `custom-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const record: StoredCustomWallpaper = {
    id,
    label: formatWallpaperLabel(file.name),
    mimeType: file.type || "image/jpeg",
    size: file.size,
    createdAt: Date.now(),
    blob: file,
  };

  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readwrite");
      const store = tx.objectStore(STORE_NAME);
      store.put(record);

      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error("Failed to save custom wallpaper."));
      tx.onabort = () => reject(tx.error ?? new Error("Wallpaper save was aborted."));
    });
    return record;
  } finally {
    db.close();
  }
}

export async function deleteCustomWallpaper(id: string): Promise<void> {
  const db = await openWallpaperDB();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readwrite");
      const store = tx.objectStore(STORE_NAME);
      store.delete(id);

      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error("Failed to delete custom wallpaper."));
      tx.onabort = () => reject(tx.error ?? new Error("Wallpaper deletion was aborted."));
    });
  } finally {
    db.close();
  }
}
