import Link from "next/link";
import { redirect } from "next/navigation";
import { InMemoriLogo } from "@/components/brand/InMemoriLogo";
import { LogoutButton } from "@/components/auth/LogoutButton";
import { CounterOrderForm } from "@/components/partners/CounterOrderForm";
import { createClient } from "@/lib/supabase/server";

const money = (value: number) => new Intl.NumberFormat("es-AR", { style: "currency", currency: "ARS", maximumFractionDigits: 0 }).format(value);
const statusLabels: Record<string, string> = {
  draft: "Borrador", pending_payment: "Pendiente de pago", paid: "Pagada",
  queued_render: "En producción", ready_to_print: "Lista para imprimir",
  printed: "Impresa", shipped: "Enviada"
};

export default async function PartnerPage() {
  const supabase = await createClient();
  const { data: { user }, error } = await supabase.auth.getUser();
  if (error || !user) redirect("/login");
  const { data: profile } = await supabase.from("profiles")
    .select("full_name,role,partner_code").eq("id", user.id).maybeSingle();
  if (!profile || profile.role !== "partner" || !profile.partner_code) redirect("/dashboard");

  const [{ data: orders }, { data: intakes }] = await Promise.all([
    supabase.from("orders").select("id,status,amount_ars,commission_ars,created_at,plans(name)")
      .eq("partner_id", user.id).order("created_at", { ascending: false }).limit(100),
    supabase.from("partner_counter_intakes").select("id,status,amount_ars,customer_name,created_at,plans(name)")
      .eq("partner_id", user.id).order("created_at", { ascending: false }).limit(100)
  ]);
  const allOrders = orders ?? [];
  const paid = allOrders.filter((order) => ["paid","queued_render","ready_to_print","printed","shipped"].includes(order.status));
  const paidSales = paid.reduce((sum, order) => sum + Number(order.amount_ars), 0);
  const commission = paid.reduce((sum, order) => sum + Number(order.commission_ars), 0);
  const referralUrl = `${process.env.NEXT_PUBLIC_APP_URL?.replace(/\/$/, "") || ""}/?ref=${encodeURIComponent(profile.partner_code)}`;

  return (
    <main className="min-h-screen">
      <header className="mx-auto flex max-w-7xl items-center justify-between px-5 py-5 sm:px-8"><InMemoriLogo /><LogoutButton /></header>
      <section className="mx-auto max-w-7xl px-5 py-10 sm:px-8">
        <p className="text-xs font-bold uppercase tracking-[0.18em] text-gold">Portal B2B</p>
        <h1 className="mt-3 font-display text-4xl font-semibold">Portal de Aliados</h1>
        <p className="mt-2 text-slate/65">{profile.full_name || "Aliado InMemori"} · Marmolerías y funerarias</p>
        <div className="mt-7 grid gap-4 md:grid-cols-3">
          <article className="rounded-2xl border border-slate/10 bg-white p-5"><p className="text-sm text-slate/55">Órdenes atribuidas</p><p className="mt-2 text-3xl font-semibold">{allOrders.length}</p></article>
          <article className="rounded-2xl border border-slate/10 bg-white p-5"><p className="text-sm text-slate/55">Ventas con pago confirmado</p><p className="mt-2 text-3xl font-semibold">{money(paidSales)}</p><p className="mt-1 text-xs text-slate/50">{paid.length} órdenes pagadas</p></article>
          <article className="rounded-2xl border border-slate/10 bg-white p-5"><p className="text-sm text-slate/55">Comisión acumulada pendiente de conciliación</p><p className="mt-2 text-3xl font-semibold">{money(commission)}</p></article>
        </div>
        <div className="mt-6 grid gap-5 lg:grid-cols-2">
          <article className="rounded-2xl border border-slate/10 bg-white p-6">
            <h2 className="font-display text-2xl font-semibold">Tu referido</h2>
            <p className="mt-3 text-sm text-slate/60">Código propio</p><p className="mt-1 text-xl font-bold tracking-wide">{profile.partner_code}</p>
            <p className="mt-4 break-all rounded-xl bg-slate/5 p-3 text-sm">{referralUrl}</p>
            <p className="mt-3 text-xs text-slate/55">La atribución se valida en servidor. La comisión solo se acumula después de un pago verificado; no hay liquidaciones desde este portal.</p>
          </article>
          <article className="rounded-2xl border border-slate/10 bg-white p-6">
            <h2 className="font-display text-2xl font-semibold">Pedido atendido en mostrador</h2>
            <p className="mt-2 text-sm text-slate/60">Registrá el plan y los datos mínimos autorizados. El registro no crea una cuenta, no cobra ni se considera una venta hasta que el cliente complete el checkout.</p>
            <CounterOrderForm />
          </article>
        </div>
        <article className="mt-6 rounded-2xl border border-slate/10 bg-white p-6">
          <h2 className="font-display text-2xl font-semibold">Historial de órdenes</h2>
          {allOrders.length ? <div className="mt-4 overflow-x-auto"><table className="w-full text-left text-sm"><thead><tr className="border-b border-slate/10 text-slate/55"><th className="py-3 pr-3">Fecha</th><th className="py-3 pr-3">Plan</th><th className="py-3 pr-3">Estado</th><th className="py-3 pr-3">Importe</th><th className="py-3">Comisión</th></tr></thead><tbody>{allOrders.map((order) => <tr key={order.id} className="border-b border-slate/5"><td className="py-3 pr-3">{new Date(order.created_at).toLocaleDateString("es-AR")}</td><td className="py-3 pr-3">{(order.plans as {name?:string}|null)?.name ?? "Plan"}</td><td className="py-3 pr-3">{statusLabels[order.status] ?? order.status}</td><td className="py-3 pr-3">{money(Number(order.amount_ars))}</td><td className="py-3">{money(Number(order.commission_ars))}</td></tr>)}</tbody></table></div> : <p className="mt-3 text-sm text-slate/60">Todavía no hay órdenes pagadas o atribuidas a tu código.</p>}
        </article>
        <article className="mt-6 rounded-2xl border border-slate/10 bg-white p-6">
          <h2 className="font-display text-2xl font-semibold">Pedidos de mostrador</h2>
          <p className="mt-2 text-sm text-slate/60">Estos registros no se contabilizan como ventas ni generan comisiones hasta que el cliente tenga cuenta y complete el checkout.</p>
          {intakes?.length ? <ul className="mt-4 divide-y divide-slate/10">{intakes.map((item) => <li key={item.id} className="flex flex-wrap justify-between gap-3 py-3 text-sm"><span>{item.customer_name || "Cliente sin nombre"} · {(item.plans as {name?:string}|null)?.name ?? "Plan"} · {money(Number(item.amount_ars))}</span><span className="text-slate/55">{item.status === "awaiting_customer_checkout" ? "Esperando checkout del cliente" : item.status}</span></li>)}</ul> : <p className="mt-3 text-sm text-slate/60">No hay pedidos de mostrador registrados.</p>}
        </article>
        <Link href="/" className="mt-8 inline-flex text-sm font-semibold text-amber-800 hover:underline">Volver al sitio público</Link>
      </section>
    </main>
  );
}
