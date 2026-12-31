"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Bell, Check, CheckCheck, MessageCircle, Package } from "lucide-react";

type Notification = {
  id: string;
  notification_type: "order_status" | "support_reply";
  title: string;
  body: string;
  href: "/dashboard#ordenes" | "/dashboard#soporte";
  created_at: string;
  read_at: string | null;
};
type NotificationPage = {
  notifications?: Notification[];
  unreadCount?: number;
  nextOffset?: number | null;
  hasMore?: boolean;
  error?: string;
};
const PAGE_SIZE = 50;

const formatDate = (value: string) => {
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? null : new Intl.DateTimeFormat("es-AR", {
    dateStyle: "medium", timeStyle: "short"
  }).format(parsed);
};

export function NotificationCenter() {
  const [items, setItems] = useState<Notification[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [filter, setFilter] = useState<"all" | "unread">("all");
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [statusMessage, setStatusMessage] = useState("");
  const [nextOffset, setNextOffset] = useState<number | null>(null);
  const requestSequence = useRef(0);
  const announceFilterChange = useRef(false);
  const appliedFilterRef = useRef<"all" | "unread">("all");
  const skipFilterLoadRef = useRef(false);

  const load = useCallback(async (offset = 0, append = false, requestedFilter: "all" | "unread" = filter) => {
    const sequence = ++requestSequence.current;
    if (append) setLoadingMore(true);
    else setLoading(true);
    setError("");
    try {
      const response = await fetch(`/api/notifications?offset=${offset}&status=${requestedFilter}`, { cache: "no-store" });
      const data: NotificationPage = await response.json();
      if (!response.ok || !Array.isArray(data.notifications)) {
        throw new Error(data.error || "No se pudieron cargar tus avisos.");
      }
      if (sequence !== requestSequence.current) return;
      if (append) {
        setItems(current => {
          const seen = new Set(current.map(item => item.id));
          return [...current, ...data.notifications!.filter(item => !seen.has(item.id))];
        });
      } else {
        setItems(data.notifications);
      }
      setUnreadCount(Number(data.unreadCount ?? 0));
      if (!append) appliedFilterRef.current = requestedFilter;
      if (!append && announceFilterChange.current) {
        setStatusMessage(requestedFilter === "unread"
          ? "Filtro aplicado: se muestran las notificaciones sin leer."
          : "Filtro aplicado: se muestran todas las notificaciones.");
        announceFilterChange.current = false;
      }
      setNextOffset(data.hasMore === true && typeof data.nextOffset === "number" ? data.nextOffset : null);
    } catch (cause) {
      if (sequence === requestSequence.current) {
        const message = cause instanceof Error ? cause.message : "La bandeja no está disponible.";
        if (!append && requestedFilter !== appliedFilterRef.current) {
          announceFilterChange.current = false;
          skipFilterLoadRef.current = true;
          setFilter(appliedFilterRef.current);
          setError(`No se pudo aplicar el filtro. Se conserva la bandeja anterior. ${message}`);
        } else {
          setError(message);
        }
      }
    } finally {
      if (sequence === requestSequence.current) {
        setLoading(false);
        setLoadingMore(false);
      }
    }
  }, [filter]);

  useEffect(() => {
    if (skipFilterLoadRef.current) {
      skipFilterLoadRef.current = false;
      return;
    }
    void load();
  }, [load]);

  function changeFilter(nextFilter: "all" | "unread") {
    if (nextFilter === filter || loading || loadingMore || Boolean(busy)) return;
    requestSequence.current += 1;
    announceFilterChange.current = true;
    setStatusMessage("");
    setError("");
    setFilter(nextFilter);
  }

  async function markRead(id?: string) {
    const key = id ?? "all";
    setBusy(key);
    setError("");
    setStatusMessage("");
    try {
      const response = await fetch("/api/notifications", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(id ? { notificationId: id } : { markAll: true }),
        cache: "no-store"
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "No se pudo actualizar la bandeja.");
      // A read request started before this confirmed mutation must not restore stale read state.
      requestSequence.current += 1;
      const updatedCount = Number(data.updated ?? 0);
      setUnreadCount(current => Math.max(0, current - updatedCount));
      setStatusMessage(id
        ? "Notificación marcada como leída."
        : updatedCount > 0
          ? `${updatedCount} notificaciones marcadas como leídas.`
          : "No había notificaciones pendientes de lectura.");
      if (filter === "unread") {
        await load(0, false, "unread");
      } else {
        const now = new Date().toISOString();
        setItems(current => current.map(item => !id || item.id === id
          ? { ...item, read_at: item.read_at ?? now } : item));
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "No se pudo actualizar el aviso.");
    } finally {
      setBusy("");
    }
  }

  return (
    <div aria-busy={loading || loadingMore} className="min-w-0">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-xs font-bold uppercase tracking-[.16em] text-amber-700">Novedades de tu espacio</p>
          <div className="mt-1 flex items-center gap-3">
            <Bell size={22} className="text-[#A66B4B]" aria-hidden="true" />
            <h2 className="font-display text-2xl font-semibold">Notificaciones</h2>
            {unreadCount > 0 && <span className="rounded-full bg-amber-100 px-2.5 py-1 text-xs font-bold text-amber-900">{unreadCount} sin leer</span>}
          </div>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-500">Avisos privados sobre cambios en tus pedidos y respuestas del equipo de soporte.</p>
          <p className="mt-1 text-xs text-slate-400">{items.length} avisos cargados · páginas de {PAGE_SIZE}</p>
        </div>
        <div className="flex gap-2">
          <button type="button" onClick={() => void load(0, false, filter)} disabled={loading || loadingMore || Boolean(busy)} className="min-h-10 rounded-full border border-slate-200 px-4 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#A66B4B] disabled:opacity-50">{loading ? "Actualizando…" : "Actualizar"}</button>
          {unreadCount > 0 && <button type="button" onClick={() => void markRead()} disabled={loading || loadingMore || Boolean(busy)} className="inline-flex min-h-10 items-center gap-2 rounded-full bg-[#17232B] px-4 text-xs font-semibold text-white transition hover:bg-[#31424B] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#A66B4B] disabled:opacity-50"><CheckCheck size={14}/>Leer todas</button>}
        </div>
      </div>

      <div className="mt-5 flex flex-wrap items-center gap-2" role="group" aria-label="Filtrar notificaciones">
        <button type="button" onClick={() => changeFilter("all")} aria-pressed={filter === "all"} disabled={loading || loadingMore || Boolean(busy)} className={filter === "all" ? "min-h-10 rounded-full bg-[#17232B] px-4 text-xs font-semibold text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#A66B4B]" : "min-h-10 rounded-full border border-slate-200 bg-white px-4 text-xs font-semibold text-slate-600 transition hover:bg-slate-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#A66B4B] disabled:opacity-50"}>Todos</button>
        <button type="button" onClick={() => changeFilter("unread")} aria-pressed={filter === "unread"} disabled={loading || loadingMore || Boolean(busy)} className={filter === "unread" ? "min-h-10 rounded-full bg-[#17232B] px-4 text-xs font-semibold text-white" : "min-h-10 rounded-full border border-slate-200 bg-white px-4 text-xs font-semibold text-slate-600 disabled:opacity-50"}>Sin leer</button>
      </div>

      {error && <p role="alert" className="mt-4 rounded-xl bg-red-50 p-3 text-sm text-red-800">{error}</p>}
      {statusMessage && <p role="status" aria-live="polite" aria-atomic="true" className="mt-4 rounded-xl bg-emerald-50 p-3 text-sm font-medium text-emerald-900">{statusMessage}</p>}
      {loading && items.length > 0 && <p role="status" className="mt-4 text-xs text-slate-500">Actualizando el filtro; mantenemos visibles tus avisos actuales hasta confirmar la respuesta…</p>}
      {loading && !items.length ? <p className="mt-5 text-sm text-slate-500">Cargando tus avisos…</p>
        : items.length === 0 && !error ? <div className="mt-5 rounded-2xl bg-[#F4F0E8] p-5"><p className="text-sm font-semibold text-slate-800">{filter === "unread" ? "No tenés avisos pendientes de lectura." : "Todavía no hay novedades."}</p><p className="mt-1 text-sm text-slate-500">{filter === "unread" ? "Cuando llegue un aviso nuevo, va a aparecer acá." : "Cuando haya un cambio en tus pedidos o una respuesta de soporte, lo vas a encontrar acá."}</p>{filter === "all" && <div className="mt-4 flex flex-wrap gap-3"><Link href="/dashboard?section=ordenes" className="inline-flex min-h-10 items-center rounded-full bg-[#17232B] px-4 text-xs font-semibold text-white transition hover:bg-[#31424B] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#A66B4B]">Ver mis pedidos</Link><Link href="/dashboard?section=soporte" className="inline-flex min-h-10 items-center rounded-full border border-[#17232B]/20 bg-white px-4 text-xs font-semibold text-[#17232B] transition hover:bg-[#F7F3EB] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#A66B4B]">Ir a soporte</Link></div>}</div>
        : <ul className="mt-5 space-y-2">
          {items.map(item => {
            const Icon = item.notification_type === "support_reply" ? MessageCircle : Package;
            const destination = item.href === "/dashboard#ordenes"
              ? "/dashboard?section=ordenes"
              : "/dashboard?section=soporte";
            return <li key={item.id} className={item.read_at ? "rounded-2xl border border-slate-200 bg-white p-4" : "rounded-2xl border border-amber-200 bg-amber-50/70 p-4"}>
              <div className="flex items-start gap-3">
                <span className="mt-1 rounded-xl bg-white p-2 text-[#A66B4B]"><Icon size={18} aria-hidden="true"/></span>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2"><h3 className="text-sm font-semibold text-[#17232B]">{item.title}</h3>{!item.read_at && <span className="rounded-full bg-amber-200 px-2 py-0.5 text-[10px] font-bold text-amber-950">Nueva</span>}</div>
                  <p className="mt-1 text-sm leading-6 text-slate-600">{item.body}</p>
                  <time dateTime={item.created_at} className="mt-2 block text-xs text-slate-400">{formatDate(item.created_at) ?? "Fecha no disponible"}</time>
                  <div className="mt-3 flex flex-wrap items-center gap-3">
                    <Link href={destination} className="text-xs font-bold text-amber-800 underline-offset-4 hover:underline">{item.notification_type === "support_reply" ? "Ver conversación" : "Ver pedido"}</Link>
                    {!item.read_at && <button type="button" onClick={() => void markRead(item.id)} disabled={Boolean(busy) || loadingMore} className="inline-flex items-center gap-1 text-xs font-semibold text-slate-600 underline-offset-4 hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#A66B4B] disabled:opacity-50">{busy === item.id ? "Actualizando…" : <><Check size={13}/>Marcar como leída</>}</button>}
                  </div>
                </div>
              </div>
            </li>;
          })}
        </ul>}
      {nextOffset !== null && <div className="mt-5 flex justify-center"><button type="button" onClick={() => void load(nextOffset, true, filter)} disabled={loading || loadingMore || Boolean(busy)} className="min-h-11 rounded-full border border-[#17232B]/20 bg-white px-5 text-sm font-semibold text-[#17232B] transition hover:bg-slate-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#A66B4B] disabled:opacity-50">{loadingMore ? "Cargando…" : "Cargar más avisos"}</button></div>}
    </div>
  );
}
