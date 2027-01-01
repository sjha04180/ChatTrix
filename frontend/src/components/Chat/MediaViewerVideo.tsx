import {
  AlertCircleIcon,
  MaximizeIcon,
  MinimizeIcon,
  PauseIcon,
  PlayIcon,
  RotateCcwIcon,
  RotateCwIcon,
  Volume2Icon,
  VolumeXIcon,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { buildVideoPosterUrl, formatMediaDuration } from "../../lib/media";

export interface MediaViewerVideoProps {
  src: string;
  initialDuration?: number;
  className?: string;
}

export function MediaViewerVideo({
  src,
  initialDuration,
  className = "",
}: MediaViewerVideoProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);

  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(initialDuration ?? 0);
  const [volume, setVolume] = useState(1);
  const [isMuted, setIsMuted] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [hasError, setHasError] = useState(false);

  const poster = buildVideoPosterUrl(src, "q-80,w-1280");

  useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener("fullscreenchange", onFsChange);
    return () => document.removeEventListener("fullscreenchange", onFsChange);
  }, []);

  const togglePlay = () => {
    const video = videoRef.current;
    if (!video) return;
    if (video.paused) {
      void video.play().catch(() => {
        // Autoplay or codec restriction
      });
    } else {
      video.pause();
    }
  };

  const seekBy = (seconds: number) => {
    const video = videoRef.current;
    if (!video) return;
    video.currentTime = Math.max(0, Math.min(video.duration || 0, video.currentTime + seconds));
  };

  const handleSeek = (value: number) => {
    const video = videoRef.current;
    if (!video) return;
    video.currentTime = value;
    setCurrentTime(value);
  };

  const handleVolumeChange = (next: number) => {
    const video = videoRef.current;
    if (!video) return;
    video.volume = next;
    video.muted = next === 0;
    setVolume(next);
    setIsMuted(next === 0);
  };

  const toggleMute = () => {
    const video = videoRef.current;
    if (!video) return;
    const nextMuted = !video.muted;
    video.muted = nextMuted;
    setIsMuted(nextMuted);
    if (!nextMuted && volume === 0) {
      video.volume = 0.7;
      setVolume(0.7);
    }
  };

  const toggleFullscreen = async () => {
    const el = containerRef.current;
    if (!el) return;
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
      } else {
        await el.requestFullscreen();
      }
    } catch {
      // Fallback: iOS native fullscreen on video element
      const video = videoRef.current as
        | (HTMLVideoElement & { webkitEnterFullscreen?: () => void })
        | null;
      video?.webkitEnterFullscreen?.();
    }
  };

  if (hasError) {
    return (
      <div className="flex flex-col items-center gap-2 rounded-2xl border border-white/10 bg-zinc-900/90 px-6 py-10 text-center text-sm text-zinc-300">
        <AlertCircleIcon className="size-9 text-red-400" />
        <p>Could not load this video.</p>
        <a
          href={src}
          target="_blank"
          rel="noopener noreferrer"
          className="mt-1 text-xs text-emerald-400 underline"
        >
          Open directly
        </a>
      </div>
    );
  }

  return (
    <div
      ref={containerRef}
      className={`group relative flex h-full w-full flex-col items-center justify-center ${className}`}
      onClick={(e) => e.stopPropagation()}
    >
      <video
        ref={videoRef}
        src={src}
        poster={poster}
        playsInline
        preload="metadata"
        onClick={togglePlay}
        onPlay={() => setIsPlaying(true)}
        onPause={() => setIsPlaying(false)}
        onEnded={() => setIsPlaying(false)}
        onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
        onLoadedMetadata={(e) => {
          if (Number.isFinite(e.currentTarget.duration)) {
            setDuration(e.currentTarget.duration);
          }
        }}
        onError={() => setHasError(true)}
        className="max-h-full max-w-full cursor-pointer object-contain"
      />

      {/* Big center play button when paused */}
      {!isPlaying ? (
        <button
          type="button"
          onClick={togglePlay}
          aria-label="Play video"
          className="absolute flex size-16 items-center justify-center rounded-full bg-black/60 text-white shadow-2xl ring-1 ring-white/20 backdrop-blur-sm transition-transform hover:scale-105 hover:bg-black/75"
        >
          <PlayIcon className="ml-1 size-7 fill-white" />
        </button>
      ) : null}

      {/* Controls bar */}
      <div className="absolute inset-x-0 bottom-0 mx-auto flex max-w-3xl flex-col gap-1.5 bg-gradient-to-t from-black/85 via-black/55 to-transparent px-3 pb-2.5 pt-8 sm:rounded-b-xl sm:px-4">
        <div className="flex items-center gap-2.5">
          <span className="w-10 text-right text-[11px] tabular-nums text-zinc-200">
            {formatMediaDuration(currentTime)}
          </span>
          <input
            type="range"
            min={0}
            max={duration || 0}
            step={0.1}
            value={Math.min(currentTime, duration || 0)}
            onChange={(e) => handleSeek(Number(e.target.value))}
            aria-label="Seek video"
            className="h-1 flex-1 cursor-pointer appearance-none rounded-full bg-white/30 accent-emerald-500"
          />
          <span className="w-10 text-[11px] tabular-nums text-zinc-300">
            {formatMediaDuration(duration)}
          </span>
        </div>

        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={togglePlay}
              aria-label={isPlaying ? "Pause" : "Play"}
              className="flex size-8 items-center justify-center rounded-full text-white hover:bg-white/15"
            >
              {isPlaying ? (
                <PauseIcon className="size-4.5 fill-white" />
              ) : (
                <PlayIcon className="size-4.5 fill-white" />
              )}
            </button>

            <button
              type="button"
              onClick={() => seekBy(-10)}
              aria-label="Back 10 seconds"
              title="Back 10s"
              className="flex size-8 items-center justify-center rounded-full text-zinc-200 hover:bg-white/15"
            >
              <RotateCcwIcon className="size-4" />
            </button>

            <button
              type="button"
              onClick={() => seekBy(10)}
              aria-label="Forward 10 seconds"
              title="Forward 10s"
              className="flex size-8 items-center justify-center rounded-full text-zinc-200 hover:bg-white/15"
            >
              <RotateCwIcon className="size-4" />
            </button>
          </div>

          <div className="flex items-center gap-1.5">
            <div className="hidden items-center gap-1.5 sm:flex">
              <button
                type="button"
                onClick={toggleMute}
                aria-label={isMuted ? "Unmute" : "Mute"}
                className="flex size-8 items-center justify-center rounded-full text-zinc-200 hover:bg-white/15"
              >
                {isMuted || volume === 0 ? (
                  <VolumeXIcon className="size-4.5" />
                ) : (
                  <Volume2Icon className="size-4.5" />
                )}
              </button>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={isMuted ? 0 : volume}
                onChange={(e) => handleVolumeChange(Number(e.target.value))}
                aria-label="Volume"
                className="h-1 w-20 cursor-pointer appearance-none rounded-full bg-white/30 accent-emerald-500"
              />
            </div>

            <button
              type="button"
              onClick={() => void toggleFullscreen()}
              aria-label={isFullscreen ? "Exit fullscreen" : "Fullscreen"}
              className="flex size-8 items-center justify-center rounded-full text-zinc-200 hover:bg-white/15"
            >
              {isFullscreen ? (
                <MinimizeIcon className="size-4.5" />
              ) : (
                <MaximizeIcon className="size-4.5" />
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
