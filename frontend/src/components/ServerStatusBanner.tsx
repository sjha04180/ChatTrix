import { LoaderIcon, RefreshCwIcon, ShieldCheckIcon, WifiOffIcon } from "lucide-react";
import { useServerStatus } from "../hooks/useServerStatus";
import { APP_NAME, AppLogo } from "./AppLogo";

const SLOW_THRESHOLD_SECONDS = 30;
const VERY_SLOW_THRESHOLD_SECONDS = 60;

function getStatusCopy(
  status: "connecting" | "connected" | "error" | "disconnected",
  elapsedSeconds: number,
): { heading: string; description: string; badge: string } {
  const heading =
    status === "connecting" ? `Waking up ${APP_NAME}...` : `Reconnecting to ${APP_NAME}...`;

  let description: string;
  if (elapsedSeconds >= VERY_SLOW_THRESHOLD_SECONDS) {
    description = "This is taking longer than expected. We're still trying to connect.";
  } else if (elapsedSeconds >= SLOW_THRESHOLD_SECONDS) {
    description = "Still preparing your connection. Thanks for your patience!";
  } else if (status === "disconnected") {
    description = "Connection lost. Attempting to restore your session automatically.";
  } else if (status === "error") {
    description = "The server is waking up or momentarily busy. Retrying automatically.";
  } else {
    description = "Our server is getting ready. This usually takes a few seconds.";
  }

  const badge =
    status === "disconnected"
      ? "Connection lost"
      : status === "error"
        ? "Reconnecting"
        : "Starting up";

  return { heading, description, badge };
}

export function ServerStatusBanner() {
  const { status, retryCount, elapsedSeconds } = useServerStatus();
  const isVisible = status !== "connected";
  const { heading, description, badge } = getStatusCopy(status, elapsedSeconds);

  return (
    <div
      role="status"
      aria-live="polite"
      aria-hidden={!isVisible}
      className={[
        "pointer-events-none fixed inset-x-3 bottom-3 z-50 transition-all duration-500 ease-out",
        "sm:inset-x-auto sm:bottom-5 sm:right-5 sm:w-[392px]",
        isVisible ? "translate-y-0 scale-100 opacity-100" : "translate-y-4 scale-95 opacity-0",
      ].join(" ")}
    >
      <div
        className={[
          "relative overflow-hidden rounded-2xl border border-border bg-surface/95 p-4 text-foreground shadow-2xl shadow-black/20 backdrop-blur-xl dark:border-white/10 dark:bg-[#1c1c1e]/92 dark:shadow-black/60",
          isVisible ? "pointer-events-auto" : "pointer-events-none",
        ].join(" ")}
      >
        {/* Subtle animated top shimmer bar */}
        <div
          aria-hidden
          className="absolute inset-x-0 top-0 h-[2px] overflow-hidden bg-accent/15"
        >
          <div className="h-full w-1/2 animate-[auth-shimmer_2s_ease-in-out_infinite] bg-linear-to-r from-transparent via-accent to-transparent" />
        </div>

        {/* Soft ambient accent glow */}
        <div
          aria-hidden
          className="pointer-events-none absolute -right-12 -top-12 size-28 rounded-full bg-accent/12 blur-2xl"
        />

        <div className="relative flex items-start gap-3.5">
          {/* App logo with animated status ring */}
          <div className="relative mt-0.5 shrink-0">
            <div className="flex size-11 items-center justify-center rounded-xl border border-border bg-background/80 shadow-sm dark:border-white/10 dark:bg-black/40">
              <AppLogo size={26} className="rounded-md" alt="" />
            </div>
            <span
              aria-hidden
              className={[
                "absolute -bottom-1 -right-1 flex size-5 items-center justify-center rounded-full border-2 border-surface shadow-sm dark:border-[#1c1c1e]",
                status === "disconnected"
                  ? "bg-amber-500 text-white"
                  : "bg-accent text-accent-foreground",
              ].join(" ")}
            >
              {status === "disconnected" ? (
                <WifiOffIcon className="size-2.5" strokeWidth={2.5} />
              ) : (
                <LoaderIcon className="size-2.5 animate-spin" strokeWidth={2.75} />
              )}
            </span>
          </div>

          <div className="min-w-0 flex-1">
            <div className="flex items-center justify-between gap-2">
              <h2 className="truncate text-[14px] font-semibold tracking-tight text-foreground">
                {heading}
              </h2>
              <span
                className={[
                  "inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-medium",
                  status === "disconnected"
                    ? "bg-amber-500/15 text-amber-600 dark:text-amber-400"
                    : "bg-accent-soft text-accent",
                ].join(" ")}
              >
                <span
                  aria-hidden
                  className={[
                    "size-1.5 rounded-full animate-pulse",
                    status === "disconnected" ? "bg-amber-500" : "bg-accent",
                  ].join(" ")}
                />
                {badge}
              </span>
            </div>

            <p className="mt-1 text-[12.5px] leading-relaxed text-muted">{description}</p>

            <div className="mt-2.5 flex items-center justify-between gap-2 border-t border-border/70 pt-2 text-[11px] text-muted dark:border-white/8">
              <span className="inline-flex min-w-0 items-center gap-1.5">
                <ShieldCheckIcon
                  className="size-3.5 shrink-0 text-emerald-500"
                  strokeWidth={2}
                  aria-hidden
                />
                <span>Please stay with us while we establish a secure connection.</span>
              </span>

              {retryCount > 0 ? (
                <span
                  className="inline-flex shrink-0 items-center gap-1 tabular-nums text-[10.5px] font-medium text-muted"
                  title="Automatic reconnection attempts"
                >
                  <RefreshCwIcon className="size-2.5 animate-spin" aria-hidden />
                  #{retryCount}
                </span>
              ) : null}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
