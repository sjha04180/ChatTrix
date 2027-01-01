import { FilmIcon, PlayIcon } from "lucide-react";
import { useState } from "react";
import { buildVideoPosterUrl, formatMediaDuration } from "../../lib/media";

export interface MessageVideoProps {
  src: string;
  duration?: number;
  onOpen?: () => void;
  className?: string;
}

/** WhatsApp-style video preview tile with poster frame, play icon, and duration badge. */
export function MessageVideo({ src, duration, onOpen, className = "" }: MessageVideoProps) {
  const posterSrc = buildVideoPosterUrl(src, "q-80,w-640");
  const [posterFailed, setPosterFailed] = useState(false);

  if (onOpen) {
    return (
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          onOpen();
        }}
        aria-label="Open video"
        className={`group relative block w-full overflow-hidden rounded-xl bg-zinc-900 text-left focus-visible:outline-2 focus-visible:outline-emerald-500 ${className}`}
      >
        {posterSrc && !posterFailed ? (
          <img
            src={posterSrc}
            alt=""
            loading="lazy"
            draggable={false}
            onError={() => setPosterFailed(true)}
            className="max-h-72 w-full min-w-[200px] object-cover transition-transform duration-200 group-hover:scale-[1.02]"
          />
        ) : (
          <div className="flex h-44 w-full min-w-[220px] items-center justify-center bg-zinc-800/90 text-zinc-400">
            <FilmIcon className="size-10 opacity-70" />
          </div>
        )}

        <span className="absolute inset-0 flex items-center justify-center bg-black/25 transition-colors group-hover:bg-black/35">
          <span className="flex size-12 items-center justify-center rounded-full bg-black/60 text-white shadow-lg ring-1 ring-white/25 backdrop-blur-xs transition-transform group-hover:scale-105">
            <PlayIcon className="ml-0.5 size-5 fill-white" />
          </span>
        </span>

        {typeof duration === "number" && duration > 0 ? (
          <span className="absolute bottom-2 left-2 rounded-md bg-black/65 px-1.5 py-0.5 text-[10.5px] font-medium tabular-nums text-white backdrop-blur-xs">
            {formatMediaDuration(duration)}
          </span>
        ) : null}
      </button>
    );
  }

  return (
    <video
      src={src}
      poster={posterSrc}
      controls
      playsInline
      preload="metadata"
      className={`max-h-64 max-w-full rounded-xl object-contain ${className}`}
    />
  );
}
