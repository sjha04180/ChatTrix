import { Button, Modal, useOverlayState } from "@heroui/react";
import { Check, ImageIcon, Trash2Icon, UploadIcon } from "lucide-react";
import { useRef, useState, useTransition, type ChangeEvent, type DragEvent } from "react";
import toast from "react-hot-toast";
import { useWallpaper } from "../context/wallpaper";
import { WALLPAPER_SECTIONS, WALLPAPERS, type Wallpaper } from "../data/wallpapers";

interface WallpaperThumbProps {
  wallpaper: Wallpaper;
  selected: boolean;
  onSelect: (id: string) => void;
  onRemove?: (id: string) => void;
}

function WallpaperThumb({ wallpaper, selected, onSelect, onRemove }: WallpaperThumbProps) {
  return (
    <div className="group relative">
      <button
        type="button"
        onClick={() => onSelect(wallpaper.id)}
        className={[
          "relative block aspect-4/3 w-full overflow-hidden rounded-xl bg-zinc-900 contain-[layout]",
          selected
            ? "outline-2 outline-offset-2 outline-white"
            : "outline-1 outline-transparent hover:outline-white/45",
          "focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-[#2a2a2c]",
        ].join(" ")}
        aria-pressed={selected}
        aria-label={`Select wallpaper ${wallpaper.label}`}
      >
        <img
          src={wallpaper.url}
          alt=""
          width={320}
          height={240}
          className="pointer-events-none h-full w-full object-cover select-none"
          loading="lazy"
          decoding="async"
          fetchPriority="low"
          sizes="(max-width: 640px) 45vw, (max-width: 1024px) 30vw, 200px"
          referrerPolicy="no-referrer"
          draggable={false}
        />
        <span className="pointer-events-none absolute inset-x-0 bottom-0 z-10 truncate bg-black/55 px-2 py-1.5 text-left text-[11px] font-medium leading-tight text-white/95">
          {wallpaper.label}
        </span>
        {selected ? (
          <span className="absolute right-1.5 top-1.5 z-10 flex size-6 items-center justify-center rounded-full bg-white text-[#1a1a1c] shadow-md">
            <Check className="size-3.5" strokeWidth={3} />
          </span>
        ) : null}
      </button>

      {onRemove ? (
        <button
          type="button"
          onClick={(event) => {
            event.stopPropagation();
            onRemove(wallpaper.id);
          }}
          aria-label={`Remove custom wallpaper ${wallpaper.label}`}
          title="Remove wallpaper"
          className={[
            "absolute left-1.5 top-1.5 z-20 flex size-6 items-center justify-center rounded-full",
            "bg-black/70 text-white/90 backdrop-blur-sm transition-all",
            "opacity-100 sm:opacity-0 sm:group-hover:opacity-100 sm:focus-visible:opacity-100",
            "hover:bg-red-500 hover:text-white focus-visible:outline-2 focus-visible:outline-white",
          ].join(" ")}
        >
          <Trash2Icon className="size-3.5" strokeWidth={2} aria-hidden />
        </button>
      ) : null}
    </div>
  );
}

export interface WallpaperPickerProps {
  isOpen?: boolean;
  onOpenChange?: (isOpen: boolean) => void;
  hideTrigger?: boolean;
}

export function WallpaperPicker({
  isOpen,
  onOpenChange,
  hideTrigger = false,
}: WallpaperPickerProps = {}) {
  const modal = useOverlayState({ isOpen, onOpenChange });
  const {
    wallpaperId,
    setWallpaperId,
    customWallpapers,
    addCustomWallpaper,
    removeCustomWallpaper,
  } = useWallpaper();
  const [, startTransition] = useTransition();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  const handleSelect = (id: string): void => {
    modal.close();
    startTransition(() => {
      setWallpaperId(id);
    });
  };

  const processFile = async (file: File | undefined): Promise<void> => {
    if (!file) return;
    setUploadError(null);
    setIsSaving(true);

    try {
      const result = await addCustomWallpaper(file);
      if (!result.ok) {
        const message = result.error ?? "Invalid image file.";
        setUploadError(message);
        toast.error(message);
        return;
      }
      toast.success("Custom wallpaper applied");
    } finally {
      setIsSaving(false);
    }
  };

  const handleFileChange = async (event: ChangeEvent<HTMLInputElement>): Promise<void> => {
    const file = event.target.files?.[0];
    event.target.value = "";
    await processFile(file);
  };

  const handleDrop = async (event: DragEvent<HTMLDivElement>): Promise<void> => {
    event.preventDefault();
    setIsDragging(false);
    const file = event.dataTransfer.files?.[0];
    await processFile(file);
  };

  const handleRemove = async (id: string): Promise<void> => {
    try {
      await removeCustomWallpaper(id);
      toast.success("Custom wallpaper removed");
    } catch {
      toast.error("Could not remove custom wallpaper");
    }
  };

  return (
    <Modal.Root state={modal}>
      {!hideTrigger ? (
        <Modal.Trigger>
          <Button
            variant="ghost"
            size="sm"
            isIconOnly
            className="text-foreground"
            aria-label="Change backdrop"
          >
            <span title="Backdrop settings" className="inline-flex items-center justify-center">
              <ImageIcon className="size-5" aria-hidden />
            </span>
          </Button>
        </Modal.Trigger>
      ) : null}

      <Modal.Backdrop variant="opaque" className="glass-modal-backdrop">
        <Modal.Container size="lg" scroll="inside" placement="center">
          <Modal.Dialog className="glass-modal max-h-[85dvh] border border-white/10 bg-[#2a2a2c] text-foreground shadow-2xl">
            <Modal.Header className="flex flex-row items-center justify-between gap-3 border-b border-white/10 pb-3">
              <Modal.Heading className="text-lg font-semibold tracking-tight text-white">
                Backdrop
              </Modal.Heading>
              <Modal.CloseTrigger />
            </Modal.Header>

            <Modal.Body className="isolate space-y-8 pt-4">
              {/* Custom Background Upload & Saved Thumbnails */}
              <section className="space-y-3" aria-labelledby="custom-bg-heading">
                <div className="flex items-center justify-between gap-2">
                  <h3 id="custom-bg-heading" className="text-sm font-medium text-zinc-400">
                    Custom Background
                  </h3>
                  {customWallpapers.length > 0 ? (
                    <span className="text-[11px] text-zinc-500">
                      {customWallpapers.length} saved locally
                    </span>
                  ) : null}
                </div>

                <div
                  onDragOver={(event) => {
                    event.preventDefault();
                    setIsDragging(true);
                  }}
                  onDragLeave={() => setIsDragging(false)}
                  onDrop={handleDrop}
                  className={[
                    "flex flex-col items-center justify-between gap-3 rounded-xl border border-dashed px-4 py-4 transition-colors sm:flex-row",
                    isDragging
                      ? "border-accent bg-accent/15"
                      : "border-white/15 bg-white/4 hover:border-white/25 hover:bg-white/6",
                  ].join(" ")}
                >
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
                    className="sr-only"
                    aria-label="Upload custom wallpaper image"
                    onChange={handleFileChange}
                  />

                  <div className="flex items-center gap-3 text-center sm:text-left">
                    <div className="hidden size-10 shrink-0 items-center justify-center rounded-xl bg-accent/15 text-accent sm:flex">
                      <UploadIcon className="size-5" strokeWidth={2} aria-hidden />
                    </div>
                    <div>
                      <p className="text-sm font-medium text-white">Upload your own wallpaper</p>
                      <p className="text-xs text-zinc-400">
                        Choose an image from your device (JPG, PNG, WEBP · max 10 MB)
                      </p>
                    </div>
                  </div>

                  <Button
                    size="sm"
                    variant="secondary"
                    isDisabled={isSaving}
                    onPress={() => fileInputRef.current?.click()}
                    className="shrink-0 bg-white/12 text-white hover:bg-white/18"
                  >
                    <UploadIcon className="size-3.5 sm:hidden" aria-hidden />
                    {isSaving ? "Saving..." : "Browse Images"}
                  </Button>
                </div>

                {uploadError ? (
                  <p role="alert" className="text-xs text-red-400">
                    {uploadError}
                  </p>
                ) : null}

                {customWallpapers.length > 0 ? (
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-4">
                    {customWallpapers.map((w) => (
                      <WallpaperThumb
                        key={w.id}
                        wallpaper={w}
                        selected={wallpaperId === w.id}
                        onSelect={handleSelect}
                        onRemove={handleRemove}
                      />
                    ))}
                  </div>
                ) : null}
              </section>

              {WALLPAPER_SECTIONS.map((section) => (
                <section key={section.id} className="space-y-3">
                  <h3 className="text-sm font-medium text-zinc-400">{section.title}</h3>
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-4">
                    {WALLPAPERS.filter((w) => w.category === section.id).map((w) => (
                      <WallpaperThumb
                        key={w.id}
                        wallpaper={w}
                        selected={wallpaperId === w.id}
                        onSelect={handleSelect}
                      />
                    ))}
                  </div>
                </section>
              ))}
            </Modal.Body>
          </Modal.Dialog>
        </Modal.Container>
      </Modal.Backdrop>
    </Modal.Root>
  );
}
