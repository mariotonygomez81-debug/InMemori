"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Activity, RefreshCw } from "lucide-react";

type WorkerName = "render" | "youtube" | "account-deletion" | "memorial-audio-cleanup";
type WorkerHealth = {
  status: "ok" | "degraded";
  processAlive: boolean;
  heartbeatAgeSeconds: number | null;
  heartbeatState: string | null;
  restartCount: number;
  restartsInWindow: number;
  restartStorm: boolean;
};
type RuntimeSnapshot = {
  status: "ok" | "degraded";
  workers: Partial<Record<WorkerName, WorkerHealth>>;
  checkedAt?: string | null;
  error?: string;
};

const WORKER_LABELS: Record<WorkerName, string> = {
  render: "Render de homenajes",
  youtube: "Publicación privada en YouTube",
  "account-deletion": "Privacidad y eliminación de cuentas",
  "memorial-audio-cleanup": "Limpieza de audio privado"
};
const WORKER_ORDER: WorkerName[] = ["render", "youtube", "account-deletion", "memorial-audio-cleanup"];

function workerState(worker: WorkerHealth | undefined) {
  if (!worker) return { label: "Sin datos", tone: "text-slate-500" };
  if (worker.heartbeatState === "disabled" && worker.processAlive) {
    return { label: "Protegido · función deshabilitada", tone: "text-amber-800" };
  }
  if (worker.status === "ok" && worker.processAlive) return { label: "Operativo", tone: "text-emerald-700" };
  return { label: "Degradado · requiere revisión", tone: "text-red-700" };
}

export function RuntimeHealthPanel() {
  const [snapshot, setSnapshot] = useState<RuntimeSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const requestId = useRef(0);

  const refresh = useCallback(async () => {
    const current = ++requestId.current;
    setLoading(true);
    setError("");
    try {
      const response = await fetch("/api/admin/runtime", { cache: "no-store" });
      const data = await response.json() as RuntimeSnapshot;
      if (current !== requestId.current) return;
      if (!response.ok && !data.workers) throw new Error(data.error || "No se pudo consultar el estado operativo.");
      setSnapshot(data);
      if (!response.ok) setError(data.error || "Hay procesos que requieren revisión.");
    } catch (cause) {
      if (current !== requestId.current) return;
      setError(cause instanceof Error ? cause.message : "No se pudo consultar el estado operativo.");
    } finally {
      if (current === requestId.current) setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
    const interval = window.setInterval(() => void refresh(), 30_000);
    return () => {
      window.clearInterval(interval);
      requestId.current += 1;
    };
  }, [refresh]);

  return (
    <section className="mb-5 rounded-2xl border border-[#17232B]/10 bg-[#FAF9F6] p-5" aria-labelledby="runtime-health-title" aria-busy={loading}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-[#A66B4B]">Estado del sistema</p>
          <h2 id="runtime-health-title" className="mt-2 flex items-center gap-2 font-display text-xl font-semibold"><Activity size={19} aria-hidden="true" /> Procesos en segundo plano</h2>
          <p className="mt-1 text-sm text-slate/60">Supervisión de los cuatro workers. Actualización automática cada 30 segundos.</p>
        </div>
        <button type="button" onClick={() => void refresh()} disabled={loading} className="inline-flex min-h-10 items-center gap-2 rounded-full border border-slate/20 px-4 py-2 text-sm font-semibold disabled:opacity-50">
          <RefreshCw size={15} aria-hidden="true" className={loading ? "animate-spin" : ""} /> {loading ? "Actualizando…" : "Actualizar"}
        </button>
      </div>
      {error && <p role="alert" className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">{error}</p>}
      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        {WORKER_ORDER.map(name => {
          const worker = snapshot?.workers[name];
          const state = workerState(worker);
          return (
            <article key={name} className="rounded-xl border border-[#17232B]/10 bg-white p-4">
              <div className="flex items-start justify-between gap-3">
                <h3 className="text-sm font-semibold text-[#17232B]">{WORKER_LABELS[name]}</h3>
                <span className={`shrink-0 text-right text-xs font-semibold ${state.tone}`}>{state.label}</span>
              </div>
              <dl className="mt-3 grid grid-cols-2 gap-x-3 gap-y-2 text-xs">
                <div><dt className="text-slate/50">Heartbeat</dt><dd className="mt-0.5 font-semibold text-slate-700">{worker?.heartbeatAgeSeconds === null || worker?.heartbeatAgeSeconds === undefined ? "Sin señal" : `${Math.round(worker.heartbeatAgeSeconds)} s`}</dd></div>
                <div><dt className="text-slate/50">Reinicios acumulados</dt><dd className="mt-0.5 font-semibold text-slate-700">{worker?.restartCount ?? "—"}</dd></div>
                <div><dt className="text-slate/50">Reinicios recientes</dt><dd className="mt-0.5 font-semibold text-slate-700">{worker?.restartsInWindow ?? "—"}</dd></div>
                <div><dt className="text-slate/50">Proceso</dt><dd className="mt-0.5 font-semibold text-slate-700">{worker?.processAlive ? "Activo" : "Sin proceso"}</dd></div>
              </dl>
              {worker?.restartStorm && <p className="mt-3 text-xs font-semibold text-red-700">Alerta: demasiados reinicios recientes.</p>}
            </article>
          );
        })}
      </div>
      {snapshot?.checkedAt && <p className="mt-3 text-right text-[11px] text-slate/45">Última lectura: {new Date(snapshot.checkedAt).toLocaleString("es-AR")}</p>}
    </section>
  );
}
