import Link from "next/link";
import { createClient } from "@/lib/supabase/server";

const labels: Record<string, string> = {
  draft: "Orden creada",
  pending_payment: "Pago en verificación",
  paid: "Pago confirmado",
  queued_render: "Pago confirmado · homenaje en cola",
  ready_to_print: "Homenaje listo para imprimir",
  printed: "Placa impresa",
  shipped: "Pedido enviado"
};

export default async function CheckoutReturnPage({ searchParams }: {
  searchParams: { order?: string; result?: string }
}) {
  const orderId = searchParams.order;
  if (!orderId || !/^[0-9a-f-]{36}$/i.test(orderId)) {
    return <ReturnMessage title="No encontramos la orden" detail="Volvé a tu cuenta para revisar tus pedidos." />;
  }

  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) {
      return <ReturnMessage title="Ingresá a tu cuenta" detail="El estado del pago solo se muestra al titular de la orden." />;
    }
    const { data: order, error } = await supabase.from("orders")
      .select("id,status,amount_ars").eq("id", orderId).eq("user_id", user.id).maybeSingle();
    if (error || !order) return <ReturnMessage title="No encontramos la orden" detail="No existe una orden visible para esta cuenta." />;
    const paid = ["paid","queued_render","ready_to_print","printed","shipped"].includes(order.status);
    return <ReturnMessage
      title={paid ? "¡Gracias! Tu pago está confirmado." : "Estamos verificando tu pago"}
      detail={paid
        ? "Mercado Pago confirmó el pago y la orden ya quedó registrada. Podés continuar desde tu cuenta."
        : "La pantalla de regreso no confirma pagos. InMemori está esperando la notificación verificada de Mercado Pago; no necesitás volver a pagar mientras se procesa."}
      status={labels[order.status] ?? "Estado en revisión"}
      amount={Number(order.amount_ars)}
    />;
  } catch {
    return <ReturnMessage title="No pudimos consultar tu orden" detail="Volvé a ingresar más tarde para revisar el estado actualizado." />;
  }
}

function ReturnMessage({ title, detail, status, amount }: {
  title: string; detail: string; status?: string; amount?: number;
}) {
  return <main className="grid min-h-screen place-items-center px-5 py-12">
    <section className="w-full max-w-lg rounded-3xl border border-slate/10 bg-white p-8 text-center shadow-sm">
      <p className="text-xs font-bold uppercase tracking-[.18em] text-gold">InMemori · Checkout</p>
      <h1 className="mt-4 font-display text-3xl font-semibold">{title}</h1>
      <p className="mt-4 text-sm leading-7 text-slate/65">{detail}</p>
      {status && <p className="mt-5 rounded-xl bg-alabaster p-3 text-sm font-semibold">{status}</p>}
      {amount !== undefined && <p className="mt-2 text-xs text-slate/50">Importe de la orden: {new Intl.NumberFormat("es-AR",{style:"currency",currency:"ARS",maximumFractionDigits:0}).format(amount)}</p>}
      <Link href="/dashboard" className="mt-7 inline-flex min-h-12 items-center justify-center rounded-full bg-slate px-6 py-3 font-semibold text-white">Ir a mi cuenta</Link>
    </section>
  </main>;
}
