"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { Menu, X } from "lucide-react";

export function WorkspaceMenuDrawer({ selectedSection, children }: { selectedSection: string; children: ReactNode }) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);

  function closeDrawer() {
    dialogRef.current?.close();
    setOpen(false);
  }

  useEffect(() => {
    if (dialogRef.current?.open) dialogRef.current.close();
  }, [selectedSection]);

  useEffect(() => {
    const desktop = window.matchMedia("(min-width: 1024px)");
    const onResize = () => { if (desktop.matches) dialogRef.current?.close(); };
    desktop.addEventListener("change", onResize);
    return () => desktop.removeEventListener("change", onResize);
  }, []);

  return <>
    <button ref={triggerRef} type="button" className="inmemori-workspace-menu-trigger"
      aria-label="Abrir menú de mi espacio" aria-haspopup="dialog" aria-expanded={open}
      onClick={() => { dialogRef.current?.showModal(); setOpen(true); }}>
      <Menu size={21} aria-hidden="true"/>
    </button>
    <dialog ref={dialogRef} className="inmemori-workspace-drawer" aria-label="Menú de mi espacio"
      onClose={() => { setOpen(false); triggerRef.current?.focus({ preventScroll: true }); }}
      onClick={event => { if (event.target === event.currentTarget) closeDrawer(); }}>
      <div className="inmemori-workspace-drawer-inner">
        <div className="inmemori-workspace-drawer-heading">
          <div><p>InMemori</p><h2>Mi espacio</h2></div>
          <button type="button" aria-label="Cerrar menú" onClick={closeDrawer}><X size={20}/></button>
        </div>
        <div onClick={event => {
          if (event.target instanceof Element && event.target.closest("a[href]")) closeDrawer();
        }}>{children}</div>
      </div>
    </dialog>
  </>;
}
