import { APP_NAME } from "../AppLogo";
import { AuthHeroPattern } from "./AuthHeroPattern";
import { GargantuaModel } from "./GargantuaModel";

const heroPanelClassName = [
  "glass-auth-hero relative flex min-h-[min(320px,42vh)] shrink-0 flex-col overflow-hidden",
  "bg-black",
  "md:w-[44%] md:max-w-xl md:border-r md:border-white/10",
  "lg:w-[42%] lg:max-w-none",
].join(" ");

export function AuthHeroPanel() {
  return (
    <section className={heroPanelClassName}>
      <AuthHeroPattern />

      {/* Soft cosmic glow behind Gargantua */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_78%_58%_at_50%_54%,rgba(255,196,140,0.14),rgba(56,120,255,0.1)_42%,transparent_76%)]"
      />

      <div className="relative z-1 flex flex-1 flex-col px-6 pb-6 pt-8 md:px-8 md:pb-8 md:pt-10">
        <div className="text-center md:text-left">
          <p className="mb-2.5 font-mono text-[10px] font-semibold uppercase tracking-[0.28em] text-zinc-400">
            Secure gateway
          </p>
          <h2 className="text-balance font-mono text-[1.15rem] font-semibold uppercase leading-snug tracking-[0.06em] text-white sm:text-[1.25rem]">
            Open {APP_NAME}
          </h2>
          <p className="mx-auto mt-2.5 max-w-[22rem] text-pretty font-mono text-[11px] font-medium leading-relaxed tracking-wide text-zinc-400 md:mx-0 md:max-w-none">
            Chats, photos, and reactions stay in sync—sign in on the right to continue.
          </p>
        </div>

        <div className="relative flex flex-1 items-center justify-center py-4">
          <div className="relative flex w-full items-center justify-center">
            <div
              aria-hidden
              className="pointer-events-none absolute inset-4 rounded-full bg-[radial-gradient(ellipse_70%_45%_at_50%_50%,rgba(255,205,155,0.16),rgba(48,118,255,0.12)_50%,transparent_75%)] blur-2xl animate-[gargantua-glow_8s_ease-in-out_infinite] motion-reduce:animate-none"
            />
            <GargantuaModel src="/gargantua.glb" />
          </div>
        </div>

        <p className="text-center font-mono text-[10px] font-medium uppercase tracking-[0.18em] text-zinc-500 md:text-left">
          End-to-end session · Encrypted in transit
        </p>
      </div>
    </section>
  );
}
