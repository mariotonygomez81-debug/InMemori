type LogoVariant = "default" | "inverted" | "icon-only";

type InMemoriLogoProps = {
  variant?: LogoVariant;
  className?: string;
};

export function InMemoriLogo({ variant = "default", className }: InMemoriLogoProps) {
  const inverted = variant === "inverted";
  const ink = inverted ? "#FAF8F5" : "#263A34";
  const wordmark = inverted ? "#FAF8F5" : "#263A34";

  return (
    <span className={["inline-flex items-center gap-3", className].filter(Boolean).join(" ")} aria-label="InMemori — historias que trascienden">
      <svg viewBox="0 0 80 80" role="img" aria-label="Símbolo InMemori: infinito y huella" className="h-14 w-14 shrink-0 sm:h-16 sm:w-16">
        <defs>
          <linearGradient id="inmemori-infinity" x1="12" y1="18" x2="68" y2="62" gradientUnits="userSpaceOnUse">
            <stop offset="0" stopColor="#D8B78A" />
            <stop offset="1" stopColor="#A66B4B" />
          </linearGradient>
        </defs>
        <rect x="2" y="2" width="76" height="76" rx="25" fill={ink} />
        <rect x="7" y="7" width="66" height="66" rx="21" fill="none" stroke="#D8B78A" strokeOpacity=".48" />
        <path d="M39.8 42.2C31.5 53.6 18 53.2 14.6 42.1c-2.4-7.8 3.5-15.2 11-14.6 5.8.5 10 6.8 14.2 14.7 4.3-7.9 8.5-14.2 14.3-14.7 7.5-.6 13.4 6.8 11 14.6-3.4 11.1-16.9 11.5-25.3.1Z" fill="none" stroke="url(#inmemori-infinity)" strokeWidth="4.5" strokeLinecap="round" strokeLinejoin="round" />
        <g fill="#F4D8B0">
          <ellipse cx="31" cy="20.5" rx="4.1" ry="5.1" transform="rotate(-25 31 20.5)" />
          <ellipse cx="40.5" cy="17.8" rx="4.1" ry="5.1" />
          <ellipse cx="50" cy="20.5" rx="4.1" ry="5.1" transform="rotate(25 50 20.5)" />
          <path d="M30.5 29.5c0-5.2 4.2-8.8 9.5-8.8s9.5 3.6 9.5 8.8c0 4.4-4.2 7.2-9.5 7.2s-9.5-2.8-9.5-7.2Z" />
        </g>
      </svg>
      {variant !== "icon-only" && (
        <span className={["flex flex-col leading-none", inverted ? "text-[#FAF8F5]" : "text-[#263A34]"].join(" ")}>
          <span className="font-display text-[1.85rem] font-semibold tracking-[-.065em] sm:text-[2rem]">InMemori</span>
          <span className="mt-2 text-[8px] font-extrabold tracking-[.2em] sm:text-[9px]">PERSONAS · MASCOTAS · HISTORIAS</span>
        </span>
      )}
    </span>
  );
}
