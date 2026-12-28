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

  return (
    <div className="mt-8 grid gap-5 lg:grid-cols-[248px_minmax(0,1fr)] lg:items-start">
      <aside aria-label="Etapas de tu homenaje" className="rounded-2xl border border-slate/10 bg-[#FAF9F6] p-4 lg:sticky lg:top-5">
        <p className="px-2 text-xs font-bold uppercase tracking-[0.16em] text-[#A66B4B]">Tu recorrido</p>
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
                    ? "flex min-h-12 w-full items-center gap-3 rounded-xl border border-[#B88655]/50 bg-white px-3 py-2 text-left text-sm font-semibold text-[#172B29] shadow-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#B88655]"
                    : "flex min-h-12 w-full items-center gap-3 rounded-xl border border-transparent px-3 py-2 text-left text-sm font-medium text-slate-600 transition hover:border-slate-200 hover:bg-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#B88655]"}
                >
                  <span className={active
                    ? "flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#172B29] text-xs font-bold text-white"
                    : "flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-white text-xs font-semibold text-slate-500"}
                  >{index + 1}</span>
                  <span className="min-w-0">{stage.title}</span>
                </button>
              </li>
            );
          })}
        </ol>
      </aside>

      <div className="min-w-0 rounded-2xl border border-slate/10 bg-white p-4 shadow-sm sm:p-6 lg:p-8">
        <header className="mb-6 border-b border-slate-100 pb-5" aria-live="polite">
          <p className="text-xs font-bold uppercase tracking-[0.16em] text-[#A66B4B]">Etapa {activeIndex + 1} de {stages.length}</p>
          <h2 className="mt-2 font-display text-2xl font-semibold text-[#172B29] sm:text-3xl">{activeStage.title}</h2>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-600">{activeStage.description}</p>
        </header>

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

        <nav aria-label="Navegación entre etapas" className="mt-7 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-5">
          <button
            type="button"
            disabled={activeIndex === 0}
            onClick={() => setActiveIndex(index => Math.max(0, index - 1))}
            className="inline-flex min-h-11 items-center justify-center rounded-full border border-slate-200 bg-white px-5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#B88655] disabled:cursor-not-allowed disabled:opacity-40"
          >
            ← Etapa anterior
          </button>
          <span className="text-xs tabular-nums text-slate-500">{activeIndex + 1} / {stages.length}</span>
          <button
            type="button"
            disabled={activeIndex === stages.length - 1}
            onClick={() => setActiveIndex(index => Math.min(stages.length - 1, index + 1))}
            className="inline-flex min-h-11 items-center justify-center rounded-full bg-[#172B29] px-5 text-sm font-semibold text-white transition hover:bg-[#263A34] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#B88655] disabled:cursor-not-allowed disabled:opacity-40"
          >
            Siguiente etapa →
          </button>
        </nav>
      </div>
    </div>
  );
}
