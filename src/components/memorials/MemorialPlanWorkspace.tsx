"use client";

import { useState, type ReactNode } from "react";

type WorkspaceStage = {
  id: string;
  title: string;
  description: string;
  content: ReactNode;
};

export function MemorialPlanWorkspace({ stages }: { stages: WorkspaceStage[] }) {
  const [activeIndex, setActiveIndex] = useState(0);
  const activeStage = stages[activeIndex];

  if (!activeStage) return null;

  const progress = ((activeIndex + 1) / stages.length) * 100;

  return (
    <div className="mt-8 grid gap-5 lg:grid-cols-[260px_minmax(0,1fr)] lg:items-start">
      <aside aria-label="Etapas de tu homenaje" className="overflow-hidden rounded-[1.6rem] border border-[#DCD8CE] bg-[#F1EEE6] shadow-[0_18px_50px_-42px_rgba(23,43,41,.55)] lg:sticky lg:top-5">
        <div className="border-b border-[#DCD8CE] bg-[#20362F] px-5 py-5 text-[#F8F3EA]">
          <p className="text-[10px] font-bold uppercase tracking-[.2em] text-[#D9B88A]">Tu recorrido InMemori</p>
          <p className="mt-2 font-display text-xl leading-tight">Cada detalle cuenta una historia.</p>
          <p className="mt-2 text-xs leading-5 text-[#D8DED7]">Avanzá a tu ritmo. Podés volver a cada etapa cuando lo necesites.</p>
        </div>
        <div className="p-3 sm:p-4">
          <p className="px-2 text-[10px] font-bold uppercase tracking-[.18em] text-[#8A6546]">Contenido del homenaje</p>
          <ol className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-1">
            {stages.map((stage, index) => {
              const active = index === activeIndex;
              return (
                <li key={stage.id}>
                  <button
                    type="button"
                    aria-current={active ? "step" : undefined}
                    aria-controls={`plan-stage-${stage.id}`}
                    onClick={() => setActiveIndex(index)}
                    className={active
                      ? "flex min-h-12 w-full items-center gap-3 rounded-xl border border-[#B88655]/55 bg-white px-3 py-2 text-left text-sm font-semibold text-[#172B29] shadow-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#B88655]"
                      : "flex min-h-12 w-full items-center gap-3 rounded-xl border border-transparent px-3 py-2 text-left text-sm font-medium text-[#59665E] transition hover:border-[#D8D0C3] hover:bg-white/80 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#B88655]"}
                  >
                    <span className={active
                      ? "flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#20362F] text-xs font-bold text-[#F8F3EA]"
                      : "flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-[#D8D0C3] bg-[#FAF9F6] text-xs font-semibold text-[#806C58]"}
                    >{String(index + 1).padStart(2, "0")}</span>
                    <span className="min-w-0">{stage.title}</span>
                  </button>
                </li>
              );
            })}
          </ol>
          <div className="mt-4 rounded-xl border border-[#DED6C8] bg-white/70 p-3">
            <p className="text-xs font-semibold text-[#20362F]">Tu historia, bajo tu cuidado</p>
            <p className="mt-1 text-xs leading-5 text-[#68736B]">Cambiar de etapa no publica ni comparte tu contenido.</p>
          </div>
        </div>
      </aside>

      <div className="min-w-0 overflow-hidden rounded-[1.6rem] border border-[#E0DDD5] bg-white shadow-[0_24px_65px_-48px_rgba(23,43,41,.5)]">
        <header className="border-b border-[#EAE6DE] bg-[linear-gradient(135deg,#FBF8F1_0%,#F2EEE5_100%)] px-5 py-6 sm:px-7 sm:py-8" aria-live="polite">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-[10px] font-bold uppercase tracking-[.2em] text-[#8A6546]">Construí un legado con sentido</p>
            <span className="rounded-full border border-[#C9B18D] bg-white/75 px-3 py-1.5 text-xs font-semibold tabular-nums text-[#684D35]">Paso {activeIndex + 1} de {stages.length}</span>
          </div>
          <h2 className="mt-3 font-display text-3xl font-semibold tracking-tight text-[#172B29] sm:text-4xl">{activeStage.title}</h2>
          <p className="mt-2 max-w-2xl text-sm leading-7 text-[#59665E]">{activeStage.description}</p>
          <div className="mt-6">
            <div className="mb-2 flex items-center justify-between gap-3 text-[10px] font-bold uppercase tracking-[.14em] text-[#7B756A]">
              <span>Tu recorrido</span><span className="tabular-nums">{Math.round(progress)}% de etapas recorridas</span>
            </div>
            <div role="progressbar" aria-label="Posición en el recorrido" aria-valuemin={1} aria-valuemax={stages.length} aria-valuenow={activeIndex + 1} className="h-1.5 overflow-hidden rounded-full bg-[#DED9CF]">
              <div className="h-full rounded-full bg-[linear-gradient(90deg,#8A6546_0%,#D5B47D_100%)] transition-[width] duration-300" style={{ width: `${progress}%` }} />
            </div>
          </div>
        </header>

        <div className="px-4 py-5 sm:px-7 sm:py-7">
          {stages.map((stage, index) => (
            <section
              key={stage.id}
              id={`plan-stage-${stage.id}`}
              aria-label={stage.title}
              hidden={index !== activeIndex}
            >
              {stage.content}
            </section>
          ))}

          <nav aria-label="Navegación entre etapas" className="mt-7 flex flex-wrap items-center justify-between gap-3 border-t border-[#EAE6DE] pt-5">
            <button
              type="button"
              disabled={activeIndex === 0}
              onClick={() => setActiveIndex(index => Math.max(0, index - 1))}
              className="inline-flex min-h-11 items-center justify-center rounded-full border border-[#D8D0C3] bg-white px-5 text-sm font-semibold text-[#45554D] transition hover:bg-[#F7F4ED] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#B88655] disabled:cursor-not-allowed disabled:opacity-40"
            >
              ← Etapa anterior
            </button>
            <span className="text-xs tabular-nums text-[#7B756A]">{activeIndex + 1} / {stages.length}</span>
            <button
              type="button"
              disabled={activeIndex === stages.length - 1}
              onClick={() => setActiveIndex(index => Math.min(stages.length - 1, index + 1))}
              className="inline-flex min-h-11 items-center justify-center rounded-full bg-[#20362F] px-6 text-sm font-semibold text-[#F8F3EA] shadow-sm transition hover:bg-[#30483E] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#B88655] disabled:cursor-not-allowed disabled:opacity-40"
            >
              Siguiente etapa →
            </button>
          </nav>
        </div>
      </div>
    </div>
  );
}
