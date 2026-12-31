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
    onSelect(id);
    if (drawerOpen) setDrawerOpen(false);
  }

  function navigation(mode: "desktop" | "drawer") {
    return <nav aria-label="Secciones administrativas" className="inmemori-admin-sections">
      {groups.map((group, index) => {
        const open = expanded === group.label;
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
