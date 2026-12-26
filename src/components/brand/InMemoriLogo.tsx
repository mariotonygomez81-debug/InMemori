type LogoVariant = "default" | "inverted" | "icon-only";

type InMemoriLogoProps = {
  variant?: LogoVariant;
  className?: string;
};

export function InMemoriLogo({ variant = "default", className }: InMemoriLogoProps) {
  const inverted = variant === "inverted";
  const ink = inverted ? "#FAF9F6" : "#0F172A";
  const paper = inverted ? "#0F172A" : "#FAF9F6";

  return (
    <span className={["inline-flex items-center gap-3", className].filter(Boolean).join(" ")} aria-label="InMemori — historias que trascienden">
      <svg viewBox="0 0 80 80" role="img" aria-label="Símbolo InMemori" className="h-14 w-14 shrink-0 sm:h-16 sm:w-16">
        <defs>
          <linearGradient id="inmemori-gold" x1="15" y1="8" x2="65" y2="72" gradientUnits="userSpaceOnUse">
            <stop offset="0" stopColor="#F4C978" />
            <stop offset="1" stopColor="#D97706" />
          </linearGradient>
        </defs>
        <rect x="3" y="3" width="74" height="74" rx="23" fill={ink} />
        <rect x="8" y="8" width="64" height="64" rx="19" fill="none" stroke={inverted ? "#D9B88A" : "#D97706"} strokeOpacity=".48" />
        <path d="M17 31V18h13M50 18h13v13M63 49v13H50M30 62H17V49" fill="none" stroke={paper} strokeWidth="4.2" strokeLinecap="round" strokeLinejoin="round" />
        <rect x="22" y="23" width="7" height="7" rx="1.5" fill={paper} />
        <rect x="51" y="23" width="7" height="7" rx="1.5" fill={paper} />
        <rect x="22" y="50" width="7" height="7" rx="1.5" fill={paper} />
        <path d="M40 60c-2.9-2.1-8.8-6.4-8.8-13.1 0-4.4 2.7-7.7 6.3-10.8 1.2-1.1 2-2.8 2.5-5.1.6 2.3 1.4 4 2.6 5.1 3.6 3.1 6.2 6.4 6.2 10.8C48.8 53.6 42.9 57.9 40 60Z" fill="url(#inmemori-gold)" />
        <path d="M40 53.3c-2.5-2-3.3-4.2-2.1-6.7.6-1.2 1.5-2.2 2.1-3.5.8 2.3 3.1 3.4 3.1 6 0 1.8-1.2 3.3-3.1 4.2Z" fill={paper} />
        <circle cx="60" cy="42" r="2.3" fill="#F4C978" />
      </svg>
      {variant !== "icon-only" && (
        <span className={["flex flex-col leading-none", inverted ? "text-[#FAF9F6]" : "text-[#0F172A]"].join(" ")}>
          <span className="font-display text-[1.85rem] font-semibold tracking-[-.065em] sm:text-[2rem]">InMemori</span>
          <span className="mt-2 text-[8px] font-extrabold tracking-[.2em] sm:text-[9px]">HISTORIAS QUE TRASCIENDEN</span>
        </span>
      )}
    </span>
  );
}
