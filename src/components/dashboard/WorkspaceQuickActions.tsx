import Link from "next/link";
import { ArrowUpRight, FileText, Heart, ShoppingBag } from "lucide-react";

const actions = [
  {
    href: "/dashboard?section=crear",
    Icon: Heart,
    kicker: "01 · COMENZAR",
    title: "Crear una historia",
    description: "Personas, mascotas y familias: cada vínculo tiene su lugar."
  },
  {
    href: "/dashboard?section=historias",
    Icon: FileText,
    kicker: "02 · CONSERVAR",
    title: "Volver a tus historias",
    description: "Revisá tus borradores y encontrá tus publicaciones."
  },
  {
    href: "/dashboard?section=ordenes",
    Icon: ShoppingBag,
    kicker: "03 · ACOMPAÑAR",
    title: "Seguir tus órdenes",
    description: "Consultá el estado de tus compras y entregas."
  }
];

export function WorkspaceQuickActions() {
  return (
    <section aria-labelledby="workspace-actions-title" className="inmemori-workspace-actions mt-6">
      <div className="mb-3 flex flex-wrap items-end justify-between gap-2">
        <div>
          <p className="text-[10px] font-bold uppercase tracking-[.2em] text-[#8B6845]">Un espacio para cada recuerdo</p>
          <h2 id="workspace-actions-title" className="mt-1 font-display text-xl font-semibold tracking-tight text-[#20352E] sm:text-2xl">¿Qué te gustaría hacer hoy?</h2>
        </div>
        <span className="text-xs text-[#68736B]">Tus próximos pasos, siempre a mano</span>
      </div>
      <div className="inmemori-workspace-action-grid">
        {actions.map(({ href, Icon, kicker, title, description }) => (
          <Link key={href} href={href} className="inmemori-workspace-action-card group">
            <span className="inmemori-workspace-action-icon"><Icon size={19} aria-hidden="true"/></span>
            <span className="inmemori-workspace-action-copy">
              <span className="inmemori-workspace-action-kicker">{kicker}</span>
              <span className="inmemori-workspace-action-title">{title}</span>
              <span className="inmemori-workspace-action-description">{description}</span>
            </span>
            <ArrowUpRight className="inmemori-workspace-action-arrow" size={19} aria-hidden="true"/>
          </Link>
        ))}
      </div>
    </section>
  );
}
