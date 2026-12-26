import { NextResponse } from "next/server";
import { getAdminContext } from "@/lib/admin/server";

export const dynamic = "force-dynamic";
export const revalidate = 0;
const noStore = { "Cache-Control": "private, no-store, max-age=0, must-revalidate", Vary: "Cookie" };
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export async function GET(_request: Request, { params }: { params: Promise<{ requestId: string }> }) {
  const context = await getAdminContext();
  if (!context || context.access.scope !== "global") {
    return NextResponse.json({ error: "Se requiere alcance administrativo global." }, { status: 403, headers: noStore });
  }
  const { requestId } = await params;
  if (!uuid.test(requestId)) return NextResponse.json({ error: "Solicitud de privacidad inválida." }, { status: 400, headers: noStore });
  try {
    const { data: requestRow, error: requestError } = await context.admin.from("account_deletion_requests")
      .select("id").eq("id", requestId).maybeSingle();
    if (requestError) return NextResponse.json({ error: "No se pudo verificar la solicitud." }, { status: 503, headers: noStore });
    if (!requestRow) return NextResponse.json({ error: "La solicitud no está disponible." }, { status: 404, headers: noStore });
    const [{ data: holds, error: holdsError }, { data: events, error: eventsError },
      { data: verifications, error: verificationsError }, { data: runs, error: runsError }] = await Promise.all([
      context.admin.from("account_deletion_retention_holds")
        .select("id,request_id,category,basis,reason,review_at,hold_until,created_at,released_at,release_reason")
        .eq("request_id", requestId).order("created_at", { ascending: false }),
      context.admin.from("account_deletion_request_events")
        .select("id,request_id,actor_id,event_type,details,created_at")
        .eq("request_id", requestId).order("created_at", { ascending: true }),
      context.admin.from("account_deletion_verifications")
        .select("id,request_id,check_code,result,evidence_sha256,checked_at")
        .eq("request_id", requestId).order("checked_at", { ascending: false }),
      context.admin.from("account_deletion_processing_runs")
        .select("id,request_id,status,manifest_item_count,started_at,updated_at,completed_at")
        .eq("request_id", requestId)
    ]);
    if (holdsError || eventsError || verificationsError || runsError) {
      return NextResponse.json({ error: "No se pudo consultar la trazabilidad de privacidad." }, { status: 503, headers: noStore });
    }
    return NextResponse.json({ holds: holds ?? [], events: events ?? [], verifications: verifications ?? [], runs: runs ?? [] }, { headers: noStore });
  } catch {
    return NextResponse.json({ error: "No se pudo consultar la trazabilidad de privacidad." }, { status: 503, headers: noStore });
  }
}
