import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { CheckoutReturnStatus } from "@/components/checkout/CheckoutReturnStatus";

export default async function CheckoutReturnPage({ searchParams }: {
  searchParams: Promise<{ order?: string; result?: string }>
}) {
  const resolvedSearchParams = await searchParams;
  const orderId = resolvedSearchParams.order;
  if (!orderId || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(orderId)) {
    return <ReturnMessage title="No encontramos la orden" detail="Volvé a tu cuenta para revisar tus pedidos." />;
  }

  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) {
      return <ReturnMessage title="Ingresá a tu cuenta" detail="El estado del pago solo se muestra al titular de la orden." />;
    }
    const { data: order, error } = await supabase.from("orders")
      .select("id,status,amount_ars,paid_at,mp_payment_id,mp_provider_status")
      .eq("id", orderId).eq("user_id", user.id).maybeSingle();
    if (error || !order) return <ReturnMessage title="No encontramos la orden" detail="No existe una orden visible para esta cuenta." />;
    return <CheckoutReturnStatus orderId={order.id} initialOrder={order} />;
  } catch {
    return <ReturnMessage title="No pudimos consultar tu orden" detail="Volvé a ingresar más tarde para revisar el estado actualizado." />;
  }
}

function ReturnMessage({ title, detail }: { title: string; detail: string }) {
  return <main className="grid min-h-screen place-items-center px-5 py-12">
    <section className="w-full max-w-lg rounded-3xl border border-slate/10 bg-white p-8 text-center shadow-sm">
      <p className="text-xs font-bold uppercase tracking-[.18em] text-gold">InMemori · Checkout</p>
      <h1 className="mt-4 font-display text-3xl font-semibold">{title}</h1>
      <p className="mt-4 text-sm leading-7 text-slate/65">{detail}</p>
      <Link href="/dashboard" className="mt-7 inline-flex min-h-12 items-center justify-center rounded-full bg-slate px-6 py-3 font-semibold text-white">Ir a mi cuenta</Link>
    </section>
  </main>;
}
