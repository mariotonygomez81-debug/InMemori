import { Flame } from "lucide-react";

type LogoVariant = "default" | "inverted" | "icon-only";

type InMemoriLogoProps = {
  variant?: LogoVariant;
  className?: string;
};

export function InMemoriLogo({ variant = "default", className }: InMemoriLogoProps) {
  const inverted = variant === "inverted";
  const ink = inverted ? "#FAF9F6" : "#0F172A";
  return (
    <span className={["inline-flex items-center gap-2.5", className].filter(Boolean).join(" ")} aria-label="InMemori — Homenajes Digitales">
      <svg viewBox="0 0 64 64" role="img" aria-label="Símbolo InMemori" className="h-12 w-12 shrink-0 sm:h-[3.35rem] sm:w-[3.35rem]">
        <rect x="2.5" y="2.5" width="59" height="59" rx="17" fill={ink} />
        <path d="M13 27V15h12M39 15h12v12M51 37v12H39M25 51H13V39" fill="none" stroke={inverted ? "#17212B" : "#FAF9F6"} strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round"/>
        <path d="M21 21h5v5h-5zM38 21h5v5h-5zM21 38h5v5h-5z" fill={inverted ? "#17212B" : "#FAF9F6"} opacity=".9"/>
        <path d="M32 48c-7.5-4.1-9.2-9.3-5.2-14.2 1.5-1.8 3.1-3.2 5.2-6.8 2.1 3.6 3.7 5 5.2 6.8C41.2 38.7 39.5 43.9 32 48Z" fill="#D97706"/>
        <path d="M32 42.5c-2.7-2-3.1-4.1-.8-6.8.3 2.2 2.7 2.8 2.7 4.8 0 .9-.7 1.7-1.9 2Z" fill="#FAF9F6"/>
      </svg>
      {variant !== "icon-only" && (
        <span className={["flex flex-col leading-none", inverted ? "text-[#FAF9F6]" : "text-[#0F172A]"].join(" ")}>
          <span className="font-display text-[1.65rem] font-semibold tracking-[-.055em] sm:text-[1.85rem]">InMemori</span>
          <span className="mt-1.5 text-[8px] font-extrabold tracking-[.19em] sm:text-[9px]">HISTORIAS QUE TRASCIENDEN</span>
        </span>
      )}
    </span>
  );
}
