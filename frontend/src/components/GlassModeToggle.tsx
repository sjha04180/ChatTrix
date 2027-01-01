import { Button } from "@heroui/react";
import { WavesIcon } from "lucide-react";
import { useTheme } from "../context/theme";

export function GlassModeToggle() {
  const { isGlassMode, toggleGlassMode } = useTheme();
  const label = isGlassMode ? "Disable Liquid Glass" : "Enable Liquid Glass";

  return (
    <Button
      variant="ghost"
      size="sm"
      isIconOnly
      aria-pressed={isGlassMode}
      aria-label={label}
      onPress={toggleGlassMode}
      className={[
        "shrink-0 transition-all duration-200",
        isGlassMode
          ? "bg-accent-soft text-accent ring-1 ring-accent/40 shadow-[0_0_12px_-3px_var(--accent)]"
          : "text-foreground",
      ].join(" ")}
    >
      <span title={label} className="inline-flex items-center justify-center">
        <WavesIcon className="size-5" strokeWidth={isGlassMode ? 2.25 : 2} aria-hidden />
      </span>
    </Button>
  );
}
