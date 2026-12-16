"use client";

import { Flame } from "lucide-react";

type LogoVariant = "default" | "inverted" | "icon-only";

type InMemoriLogoProps = {
  variant?: LogoVariant;
  className?: string;
};

export function InMemoriLogo({ variant = "default", className }: InMemoriLogoProps) {
  const inverted = variant === "inverted";
  return (
    <span className={[
      "inline-flex items-center gap-2",
      inverted ? "text-alabaster" : "text-slate",
      className
    ].filter(Boolean).join(" ")} aria-label="InMemori — Homenajes Digitales">
      <span className="relative grid h-10 w-10 shrink-0 grid-cols-3 grid-rows-3 gap-[2px] rounded-md border-2 border-current p-1" aria-hidden="true">
        <span className="rounded-tl-sm border-l-[3px] border-t-[3px] border-current" />
        <span className="border-t-[3px] border-current" />
        <span className="rounded-tr-sm border-r-[3px] border-t-[3px] border-current" />
        <span className="border-l-[3px] border-current" />
        <span className="flex items-center justify-center text-gold"><Flame size={15} fill="currentColor" strokeWidth={1.5} /></span>
        <span className="border-r-[3px] border-current" />
        <span className="rounded-bl-sm border-b-[3px] border-l-[3px] border-current" />
        <span className="border-b-[3px] border-current" />
        <span className="rounded-br-sm border-b-[3px] border-r-[3px] border-current" />
      </span>
      {variant !== "icon-only" && (
        <span className="flex flex-col leading-tight">
          <span className="font-display text-xl font-semibold tracking-tight">InMemori</span>
          <span className="text-[8px] font-semibold tracking-[0.12em]">HOMENAJES DIGITALES</span>
        </span>
      )}
    </span>
  );
}
