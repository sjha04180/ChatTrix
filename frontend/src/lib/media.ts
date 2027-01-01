import { isImageKitUrl, withTransform } from "./imagekit";

/** Matches backend Multer limit (`backend/src/middleware/upload.middlware.js`). */
export const MEDIA_MAX_FILE_SIZE_BYTES = 25 * 1024 * 1024;
export const MEDIA_MAX_BATCH_COUNT = 12;

export type MediaKind = "image" | "video";

export interface MediaMetadata {
  fileName?: string;
  mimeType?: string;
  size?: number;
  width?: number;
  height?: number;
  duration?: number;
}

export interface PendingMediaItem {
  id: string;
  file: File;
  previewUrl: string;
  kind: MediaKind;
  caption: string;
  captionHistory: string[];
  historyIndex: number;
  status: "ready" | "uploading" | "sent" | "failed";
  progress: number;
  error?: string;
  metadata?: MediaMetadata;
}

export function validateMediaFile(file: File): string | null {
  const isImage = file.type.startsWith("image/");
  const isVideo = file.type.startsWith("video/");

  if (!isImage && !isVideo) {
    return `"${file.name}" is not a supported image or video.`;
  }

  if (file.size > MEDIA_MAX_FILE_SIZE_BYTES) {
    const mb = (file.size / (1024 * 1024)).toFixed(1);
    return `"${file.name}" is ${mb} MB (max 25 MB).`;
  }

  return null;
}

export function createPendingMediaItem(file: File): PendingMediaItem {
  return {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`,
    file,
    previewUrl: URL.createObjectURL(file),
    kind: file.type.startsWith("video/") ? "video" : "image",
    caption: "",
    captionHistory: [""],
    historyIndex: 0,
    status: "ready",
    progress: 0,
    metadata: {
      fileName: file.name,
      mimeType: file.type,
      size: file.size,
    },
  };
}

export function revokePendingMediaItems(items: Pick<PendingMediaItem, "previewUrl">[]): void {
  for (const item of items) {
    if (item.previewUrl.startsWith("blob:")) {
      URL.revokeObjectURL(item.previewUrl);
    }
  }
}

/** ImageKit extracts a video poster frame by appending `/ik-thumbnail.jpg`. */
export function buildVideoPosterUrl(url: string, transform = "q-80,w-640"): string | undefined {
  if (!isImageKitUrl(url)) return undefined;
  const [path] = url.split("?");
  return withTransform(`${path}/ik-thumbnail.jpg`, transform);
}

export function formatMediaDuration(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return "0:00";
  const total = Math.floor(seconds);
  const hrs = Math.floor(total / 3600);
  const mins = Math.floor((total % 3600) / 60);
  const secs = total % 60;
  if (hrs > 0) {
    return `${hrs}:${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
  }
  return `${mins}:${String(secs).padStart(2, "0")}`;
}

export function getMediaDownloadFilename(
  url: string,
  kind: MediaKind,
  originalName?: string,
): string {
  if (originalName?.trim()) {
    return originalName.trim().replace(/[^a-zA-Z0-9._-]/g, "_");
  }
  const cleanUrl = url.split("?")[0] ?? "";
  const lastSegment = cleanUrl.split("/").pop();
  if (lastSegment && lastSegment.includes(".")) {
    return lastSegment.replace(/[^a-zA-Z0-9._-]/g, "_");
  }
  return `chattrix-${kind}-${Date.now()}.${kind === "video" ? "mp4" : "jpg"}`;
}

export async function downloadMediaFile(url: string, filename: string): Promise<boolean> {
  try {
    const response = await fetch(url, { mode: "cors" });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const blob = await response.blob();
    const blobUrl = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = blobUrl;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    window.setTimeout(() => URL.revokeObjectURL(blobUrl), 1000);
    return true;
  } catch {
    // Fallback if cross-origin headers block fetch().
    try {
      const link = document.createElement("a");
      link.href = url;
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      return true;
    } catch {
      return false;
    }
  }
}

export function generateMediaGroupId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `grp-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}
