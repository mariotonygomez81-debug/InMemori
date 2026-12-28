import Link from "next/link";
import { redirect } from "next/navigation";
import { InMemoriLogo } from "@/components/brand/InMemoriLogo";
import { LogoutButton } from "@/components/auth/LogoutButton";
import { CounterOrderForm } from "@/components/partners/CounterOrderForm";
import { PartnerOrderHistory } from "@/components/partners/PartnerOrderHistory";
import { PartnerCounterIntakeHistory } from "@/components/partners/PartnerCounterIntakeHistory";
import { PartnerSettlementHistory } from "@/components/partners/PartnerSettlementHistory";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getRuntimeEnv } from "@/lib/runtime-env";
import { mergeCommercialCatalogPrices } from "@/lib/commercial-catalog";

const PAGE_SIZE = 50;
const money = (value: number) => new Intl.NumberFormat("es-AR", { style: "currency", currency: "ARS", maximumFractionDigits: 0 }).format(value);

export default async function PartnerPage() {
  const supabase = await createClient();
  const { data: { user }, error } = await supabase.auth.getUser();
  if (error || !user) redirect("/login");
  const [{ data: profile }, { data: partnerAccount }] = await Promise.all([
    supabase.from("profiles").select("full_name").eq("id", user.id).maybeSingle(),
    supabase.from("partner_accounts").select("partner_code,commission_rate").eq("user_id", user.id).eq("active", true).maybeSingle()
  ]);
  if (!profile || !partnerAccount?.partner_code) redirect("/dashboard");

  const admin = createAdminClient();
  const [{ data: orderRows, count: orderCount, error: ordersError }, { data: intakeRows, count: intakeCount, error: intakesError }, { data: summaryData, error: summaryError }, { data: settlementRows, count: settlementCount, error: settlementsError }, { data: catalogRows, error: catalogError }] = await Promise.all([
    admin.from("orders").select("id,status,amount_ars,commission_ars,created_at,plans(name)", { count: "exact" })
      .eq("partner_id", user.id).order("created_at", { ascending: false }).order("id", { ascending: false }).range(0, PAGE_SIZE),
    admin.from("partner_counter_intakes").select("id,status,amount_ars,customer_name,created_at,plans(name)", { count: "exact" })
      .eq("partner_id", user.id).order("created_at", { ascending: false }).order("id", { ascending: false }).range(0, PAGE_SIZE),
    admin.rpc("get_partner_commission_summary", { p_partner_id: user.id }),
    admin.from("partner_commission_settlements").select("id,reference,total_ars,item_count,created_at", { count: "exact" })
      .eq("partner_id", user.id).order("created_at", { ascending: false }).order("id", { ascending: false }).range(0, PAGE_SIZE),
    admin.from("plans").select("slug,price_ars")
  ]);
  if (ordersError || intakesError || summaryError || settlementsError || catalogError) throw new Error("No se pudo consultar la actividad, las comisiones o el catálogo del aliado.");
  const catalogPlans = mergeCommercialCatalogPrices(catalogRows ?? []);
  if (!catalogPlans) throw new Error("El catálogo comercial está incompleto o tiene precios inválidos.");
  const allOrders = (orderRows ?? []).slice(0, PAGE_SIZE);
  const initialOrderPage = { offset: 0, limit: PAGE_SIZE, hasMore: (orderRows ?? []).length > PAGE_SIZE, nextOffset: (orderRows ?? []).length > PAGE_SIZE ? PAGE_SIZE : null, totalCount: orderCount ?? 0 };
  const initialIntakes = (intakeRows ?? []).slice(0, PAGE_SIZE);
  const initialIntakePage = { offset: 0, limit: PAGE_SIZE, hasMore: (intakeRows ?? []).length > PAGE_SIZE, nextOffset: (intakeRows ?? []).length > PAGE_SIZE ? PAGE_SIZE : null, totalCount: intakeCount ?? 0 };
  const initialSettlements = (settlementRows ?? []).slice(0, PAGE_SIZE);
  const initialSettlementPage = { offset: 0, limit: PAGE_SIZE, hasMore: (settlementRows ?? []).length > PAGE_SIZE, nextOffset: (settlementRows ?? []).length > PAGE_SIZE ? PAGE_SIZE : null, totalCount: settlementCount ?? 0 };
  const paidSales = Number(summaryData?.paid_sales_ars ?? 0);
  const paidOrderCount = Number(summaryData?.paid_order_count ?? 0);
  const commission = Number(summaryData?.pending_commission_ars ?? 0);
  const settledCommission = Number(summaryData?.settled_commission_ars ?? 0);
  const referralUrl = `${getRuntimeEnv("NEXT_PUBLIC_APP_URL")?.replace(/\/$/, "") || ""}/?ref=${encodeURIComponent(partnerAccount.partner_code)}`;

  return (
    <main className="min-h-screen">
      <header className="mx-auto flex max-w-7xl items-center justify-between px-5 py-5 sm:px-8"><InMemoriLogo /><LogoutButton /></header>
      <section className="mx-auto max-w-7xl px-5 py-10 sm:px-8">
        <p className="text-xs font-bold uppercase tracking-[0.18em] text-gold">Portal B2B</p>
        <h1 className="mt-3 font-display text-4xl font-semibold">Portal de Aliados</h1>
        <p className="mt-2 text-slate/65">{profile.full_name || "Aliado InMemori"} · Marmolerías y funerarias</p>
        <div className="mt-7 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <article className="rounded-2xl border border-slate/10 bg-white p-5"><p className="text-sm text-slate/55">Órdenes atribuidas</p><p className="mt-2 text-3xl font-semibold">{orderCount ?? 0}</p></article>
          <article className="rounded-2xl border border-slate/10 bg-white p-5"><p className="text-sm text-slate/55">Ventas con pago confirmado</p><p className="mt-2 text-3xl font-semibold">{money(paidSales)}</p><p className="mt-1 text-xs text-slate/50">{paidOrderCount} órdenes pagadas</p></article>
          <article className="rounded-2xl border border-slate/10 bg-white p-5"><p className="text-sm text-slate/55">Comisión pendiente de liquidación</p><p className="mt-2 text-3xl font-semibold">{money(commission)}</p></article>
          <article className="rounded-2xl border border-slate/10 bg-white p-5"><p className="text-sm text-slate/55">Comisiones ya liquidadas</p><p className="mt-2 text-3xl font-semibold">{money(settledCommission)}</p></article>
        </div>
        <div className="mt-6 grid gap-5 lg:grid-cols-2">
          <article className="rounded-2xl border border-slate/10 bg-white p-6">
            <h2 className="font-display text-2xl font-semibold">Tu referido</h2>
            <p className="mt-3 text-sm text-slate/60">Código propio</p><p className="mt-1 text-xl font-bold tracking-wide">{partnerAccount.partner_code}</p>
            <p className="mt-4 break-all rounded-xl bg-slate/5 p-3 text-sm">{referralUrl}</p>
            <p className="mt-3 text-xs text-slate/55">La atribución se valida en servidor. La comisión solo se acumula después de un pago verificado; no hay liquidaciones desde este portal.</p>
          </article>
          <article className="rounded-2xl border border-slate/10 bg-white p-6">
            <h2 className="font-display text-2xl font-semibold">Pedido atendido en mostrador</h2>
            <p className="mt-2 text-sm text-slate/60">Registrá el plan y los datos mínimos autorizados. El registro no crea una cuenta, no cobra ni se considera una venta hasta que el cliente complete el checkout.</p>
            <CounterOrderForm plans={catalogPlans} />
          </article>
        </div>
        <article className="mt-6 rounded-2xl border border-slate/10 bg-white p-6">
          <h2 className="font-display text-2xl font-semibold">Historial de órdenes</h2>
          <PartnerOrderHistory orders={allOrders as Array<{id:string;status:string;amount_ars:number;commission_ars:number;created_at:string;plans:{name?:string}|null}>} initialPage={initialOrderPage} totalCount={orderCount ?? 0} />
        </article>
        <article className="mt-6 rounded-2xl border border-slate/10 bg-white p-6">
          <h2 className="font-display text-2xl font-semibold">Pedidos de mostrador</h2>
          <p className="mt-2 text-sm text-slate/60">Estos registros no se contabilizan como ventas ni generan comisiones hasta que el cliente tenga cuenta y complete el checkout.</p>
          <PartnerCounterIntakeHistory intakes={initialIntakes as Array<{id:string;status:string;amount_ars:number;customer_name:string|null;created_at:string;plans:{name?:string}|null}>} initialPage={initialIntakePage} totalCount={intakeCount ?? 0} />
        </article>
        <article className="mt-6 rounded-2xl border border-slate/10 bg-white p-6">
          <h2 className="font-display text-2xl font-semibold">Historial de liquidaciones</h2>
          <PartnerSettlementHistory settlements={initialSettlements as Array<{id:string;reference:string;total_ars:number;item_count:number;created_at:string}>} initialPage={initialSettlementPage} totalCount={settlementCount ?? 0} />
        </article>
        <Link href="/" className="mt-8 inline-flex text-sm font-semibold text-amber-800 hover:underline">Volver al sitio público</Link>
      </section>
    </main>
  );
}
