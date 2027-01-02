import { APP_NAME } from "../AppLogo";
import { AuthHeroPattern } from "./AuthHeroPattern";

const heroPanelClassName = [
  "glass-auth-hero relative flex min-h-[min(320px,42vh)] shrink-0 flex-col overflow-hidden",
  "bg-[#020611]",
  "md:w-[44%] md:max-w-xl md:border-r md:border-white/10",
  "lg:w-[42%] lg:max-w-none",
].join(" ");

export function AuthHeroPanel() {
  return (
    <section className={heroPanelClassName}>
      <AuthHeroPattern />

      {/* Subtle electric-blue cosmic glow behind the globe */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_50%_54%,rgba(14,165,233,0.18),rgba(37,99,235,0.08)_44%,transparent_72%)]"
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

        <div className="relative flex flex-1 items-center justify-center py-6 md:py-4">
          <div className="relative w-[min(92%,21rem)] animate-[auth-float-y_6s_ease-in-out_infinite] motion-reduce:animate-none sm:w-[min(88%,23rem)] md:w-[min(92%,25rem)]">
            <div
              aria-hidden
              className="pointer-events-none absolute inset-4 rounded-full bg-[radial-gradient(circle,rgba(56,189,248,0.28),rgba(37,99,235,0.14)_52%,transparent_76%)] blur-2xl"
            />
            <img
              src="/globe.png"
              alt="Connected glowing globe representing global real-time messaging"
              width={1024}
              height={1024}
              className="relative aspect-square w-full object-contain object-center select-none drop-shadow-[0_12px_40px_rgba(14,165,233,0.22)]"
              draggable={false}
              decoding="async"
            />
          </div>
        </div>

        <p className="text-center font-mono text-[10px] font-medium uppercase tracking-[0.18em] text-zinc-500 md:text-left">
          End-to-end session · Encrypted in transit
        </p>
      </div>
    </section>
  );
}
