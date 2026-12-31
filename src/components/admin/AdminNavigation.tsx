"use client";

import { useEffect, useId, useRef, useState } from "react";
import {
  Activity, ChevronDown, ChevronRight, ClipboardList, Film, Handshake,
  Heart, LayoutDashboard, LifeBuoy, Menu, MessageSquare, Shield, ShoppingBag,
  Tags, UsersRound, Video, Wrench, X, KeyRound, type LucideIcon
} from "lucide-react";

export type AdminTab = "overview" | "orders" | "memorials" | "commissions" | "videos" | "users" | "access" | "audit" | "render-review" | "plans" | "moderation" | "support" | "privacy" | "tools";
type Group = { label: string; items: Array<[AdminTab, string]> };

const icons: Record<AdminTab, LucideIcon> = {
  overview: LayoutDashboard, orders: ShoppingBag, memorials: Heart,
  moderation: MessageSquare, support: LifeBuoy, privacy: Shield,
  commissions: Handshake, videos: Video, tools: Wrench, users: UsersRound,
  access: KeyRound, audit: ClipboardList, "render-review": Film, plans: Tags
};

export function AdminNavigation({ groups, active, onSelect }: {
  groups: Group[]; active: AdminTab; onSelect: (tab: AdminTab) => void;
}) {
  const activeGroup = groups.find(group => group.items.some(([id]) => id === active))?.label ?? groups[0]?.label;
  const activeLabel = groups.flatMap(group => group.items).find(([id]) => id === active)?.[1] ?? "Resumen";
  const [expanded, setExpanded] = useState<string | null>(activeGroup ?? null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [sectionQuery, setSectionQuery] = useState("");
  const normalizedQuery = sectionQuery.trim().normalize("NFD").replace(/[\\u0300-\\u036f]/g, "").toLocaleLowerCase();
  const visibleGroups = groups.map(group => ({
    ...group,
    items: group.label.normalize("NFD").replace(/[\\u0300-\\u036f]/g, "").toLocaleLowerCase().includes(normalizedQuery)
      ? group.items
      : group.items.filter(([, label]) => label.normalize("NFD").replace(/[\\u0300-\\u036f]/g, "").toLocaleLowerCase().includes(normalizedQuery))
  })).filter(group => group.items.length > 0);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const prefix = useId();

  useEffect(() => { setExpanded(activeGroup ?? null); }, [activeGroup, active]);
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (drawerOpen && !dialog.open) dialog.showModal();
    if (!drawerOpen && dialog.open) dialog.close();
  }, [drawerOpen]);
  useEffect(() => {
    const desktop = window.matchMedia("(min-width: 1024px)");
    const closeOnDesktop = () => { if (desktop.matches) setDrawerOpen(false); };
    desktop.addEventListener("change", closeOnDesktop);
    return () => desktop.removeEventListener("change", closeOnDesktop);
  }, []);

  function choose(id: AdminTab) {
    setSectionQuery("");
    onSelect(id);
    if (drawerOpen) setDrawerOpen(false);
  }

  function navigation(mode: "desktop" | "drawer") {
    return <nav aria-label="Secciones administrativas" className="inmemori-admin-sections">
      <div className="mb-3 rounded-xl border border-white/15 bg-white/5 p-2">
        <label htmlFor={`${prefix}-${mode}-section-search`} className="mb-1 block px-1 text-xs font-semibold text-[#E0CEAF]">Buscar sección</label>
        <div className="flex items-center gap-2">
          <input id={`${prefix}-${mode}-section-search`} type="search" value={sectionQuery} onChange={event => setSectionQuery(event.target.value)} placeholder="Ej. usuarios, pagos, soporte" autoComplete="off" className="min-h-10 min-w-0 flex-1 rounded-lg border border-white/15 bg-[#142820] px-3 text-sm text-[#FAF8F3] placeholder:text-[#B9C5BA] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E9D4B1]" />
          {sectionQuery && <button type="button" aria-label="Limpiar búsqueda de secciones" onClick={() => setSectionQuery("")} className="min-h-10 rounded-lg px-2 text-xs font-semibold text-[#E9D4B1] hover:bg-white/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E9D4B1]">Limpiar</button>}
        </div>
        {normalizedQuery && <p role="status" aria-live="polite" className="mt-2 px-1 text-xs text-[#D5E0D5]">{visibleGroups.reduce((total, group) => total + group.items.length, 0)} secciones encontradas</p>}
      </div>
      {visibleGroups.length === 0 && <p role="status" className="rounded-lg border border-white/15 px-3 py-4 text-sm text-[#E4E9E2]">No hay secciones que coincidan. Probá con otro término.</p>}
      {visibleGroups.map((group, index) => {
        const open = normalizedQuery.length > 0 || expanded === group.label;
        const panelId = `${prefix}-${mode}-${index}`;
        return <div key={group.label} className="inmemori-admin-group">
          <button type="button" className="inmemori-admin-group-toggle" aria-expanded={open} aria-controls={panelId}
            onClick={() => setExpanded(open ? null : group.label)}>
            <span>{group.label}</span><ChevronDown size={17} aria-hidden="true" className={open ? "rotate-180" : ""}/>
          </button>
          <div id={panelId} hidden={!open} className="inmemori-admin-group-items">
            {group.items.map(([id, label]) => {
              const Icon = icons[id];
              return <button key={id} type="button" aria-current={active === id ? "page" : undefined}
                className="inmemori-admin-item" onClick={() => choose(id)}>
                <Icon size={18} strokeWidth={1.8} aria-hidden="true"/><span>{label}</span>
                {active === id && <ChevronRight className="inmemori-admin-current-arrow" size={15} aria-hidden="true"/>}
              </button>;
            })}
          </div>
        </div>;
      })}
    </nav>;
  }

  return <div className="inmemori-admin-navigation">
    <aside className="inmemori-admin-sidebar">
      <div className="inmemori-admin-nav-heading"><Activity size={19} aria-hidden="true"/><span>Administración</span></div>
      {navigation("desktop")}
    </aside>
    <button ref={triggerRef} type="button" className="inmemori-admin-drawer-trigger" aria-haspopup="dialog"
      aria-expanded={drawerOpen} onClick={() => setDrawerOpen(true)}>
      <Menu size={20} aria-hidden="true"/><span>Menú de administración</span><ChevronRight size={17} aria-hidden="true"/>
    </button>
    <dialog ref={dialogRef} className="inmemori-admin-drawer" aria-label="Menú de administración"
      onClose={() => { setDrawerOpen(false); triggerRef.current?.focus(); }}
      onClick={event => { if (event.target === event.currentTarget) setDrawerOpen(false); }}>
      <div className="inmemori-admin-drawer-inner">
        <div className="inmemori-admin-nav-heading"><Activity size={19} aria-hidden="true"/><span>Administración</span>
          <button type="button" className="inmemori-admin-drawer-close" aria-label="Cerrar menú" onClick={() => setDrawerOpen(false)}><X size={20}/></button>
        </div>
        <p className="inmemori-admin-drawer-current" aria-live="polite"><span>Sección {groups.flatMap(group=>group.items).findIndex(([id])=>id===active)+1} de {groups.reduce((total,group)=>total+group.items.length,0)}</span> · Sección actual: <strong>{activeLabel}</strong></p>
        {navigation("drawer")}
      </div>
    </dialog>
  </div>;
}
