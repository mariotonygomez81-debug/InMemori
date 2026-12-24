import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";
export const revalidate = 0;
const NO_STORE = { "Cache-Control": "private, no-store, max-age=0, must-revalidate", Vary: "Cookie" };
const MAX_ROWS = 5000;
const PAGE_SIZE = 500;

async function readRows(query: any, label: string) {
  const rows: any[] = [];
  for (let offset = 0; offset < MAX_ROWS; offset += PAGE_SIZE) {
    const { data, error } = await query.range(offset, offset + PAGE_SIZE - 1);
    if (error) throw new Error(`EXPORT_READ_FAILED:${label}`);
    const page = data ?? [];
    rows.push(...page);
    if (page.length < PAGE_SIZE) return rows;
  }
  throw new Error(`EXPORT_LIMIT_REACHED:${label}`);
}

export async function GET() {
  const session = await createClient();
  const { data: { user }, error: authError } = await session.auth.getUser();
  if (authError || !user) {
    return NextResponse.json({ error: "Iniciá sesión para descargar tus datos." }, { status: 401, headers: NO_STORE });
  }

  try {
    const admin = createAdminClient();
    const [profiles, memorials, orders, tickets] = await Promise.all([
      readRows(admin.from("profiles").select("id,full_name,email,phone,role,created_at").eq("id", user.id), "profile"),
      readRows(admin.from("memorials").select("id,order_id,slug,category,story_purpose,life_status,full_name,birth_date,death_date,epitaph,biography_raw,biography_ai_enhanced,cover_photo_url,cemetery_name,grave_lat,grave_lng,grave_sector_notes,created_at,archived_at,is_preview_draft,is_public,published_at").eq("user_id", user.id).order("created_at", { ascending: true }), "memorials"),
      readRows(admin.from("orders").select("id,plan_id,status,amount_ars,commission_ars,shipping_data,tracking_code,tracking_carrier,tracking_url,created_at,paid_at,mp_provider_status,mp_payment_id,mp_preference_id").eq("user_id", user.id).order("created_at", { ascending: true }), "orders"),
      readRows(admin.from("support_tickets").select("id,subject,category,status,created_at,updated_at,last_activity_at").eq("user_id", user.id).order("created_at", { ascending: true }), "support_tickets")
    ]);

    const memorialIds = memorials.map((row: { id: string }) => row.id);
    const orderIds = orders.map((row: { id: string }) => row.id);
    const ticketIds = tickets.map((row: { id: string }) => row.id);
    const [media, renderJobs, capsules, capsuleEvents, orderEvents, supportMessages, familyOut, familyIn, familyEventsOut, familyEventsIn, qrPlates, publicationConsents, publicationHistory] = await Promise.all([
      memorialIds.length ? readRows(admin.from("media_items").select("id,memorial_id,media_type,caption,sort_order,created_at,upload_status,mime_type,byte_size").eq("owner_id", user.id).in("memorial_id", memorialIds).order("created_at", { ascending: true }), "media_items") : [],
      memorialIds.length ? readRows(admin.from("render_jobs").select("id,memorial_id,status,progress,current_step,created_at,updated_at").in("memorial_id", memorialIds).order("created_at", { ascending: true }), "render_jobs") : [],
      memorialIds.length ? readRows(admin.from("time_capsules").select("id,memorial_id,title,message,unlock_date,release_status,public_release_enabled,public_consent_at,released_at,created_at,updated_at").eq("owner_id", user.id).in("memorial_id", memorialIds).order("created_at", { ascending: true }), "time_capsules") : [],
      memorialIds.length ? readRows(admin.from("time_capsule_events").select("capsule_id,memorial_id,event_type,event_at").eq("owner_id", user.id).in("memorial_id", memorialIds).order("event_at", { ascending: true }), "time_capsule_events") : [],
      orderIds.length ? readRows(admin.from("order_status_events").select("id,order_id,event_type,previous_status,status,occurred_at").in("order_id", orderIds).order("occurred_at", { ascending: true }), "order_status_events") : [],
      ticketIds.length ? readRows(admin.from("support_ticket_messages").select("id,ticket_id,sender_role,body,created_at").in("ticket_id", ticketIds).order("created_at", { ascending: true }), "support_ticket_messages") : [],
      memorialIds.length ? readRows(admin.from("memorial_family_links").select("id,requester_memorial_id,target_memorial_id,relationship_type,status,created_at,responded_at,revoked_at").in("requester_memorial_id", memorialIds), "family_links_out") : [],
      memorialIds.length ? readRows(admin.from("memorial_family_links").select("id,requester_memorial_id,target_memorial_id,relationship_type,status,created_at,responded_at,revoked_at").in("target_memorial_id", memorialIds), "family_links_in") : [],
      memorialIds.length ? readRows(admin.from("memorial_family_link_events").select("id,link_id,requester_memorial_id,target_memorial_id,event_type,created_at").in("requester_memorial_id", memorialIds), "family_events_out") : [],
      memorialIds.length ? readRows(admin.from("memorial_family_link_events").select("id,link_id,requester_memorial_id,target_memorial_id,event_type,created_at").in("target_memorial_id", memorialIds), "family_events_in") : [],
      memorialIds.length ? readRows(admin.from("memorial_qr_plates").select("id,memorial_id,order_id,created_at,triangle_count,volume_mm3,qr_matrix_modules,geometry").in("memorial_id", memorialIds), "qr_plates") : [],
      memorialIds.length ? readRows(admin.from("memorial_publications").select("memorial_id,consent_version,consent_at,revoked_at,show_birth_date,show_death_date,show_epitaph,show_biography,show_cemetery,show_gps,show_sector_notes,public_photo_ids,show_family_tree,family_tree_consent_at,show_life_status,life_status_consent_version,life_status_consent_at").eq("owner_id", user.id).in("memorial_id", memorialIds), "publication_consents") : [],
      memorialIds.length ? readRows(admin.from("memorial_publication_events").select("id,memorial_id,event_type,consent_version,event_data,created_at").eq("owner_id", user.id).in("memorial_id", memorialIds).order("created_at", { ascending: true }), "publication_history") : []
    ]);

    const uniqueById = (rows: any[]) => Array.from(new Map(rows.map(row => [row.id, row])).values());
    const uniqueEvents = (rows: any[]) => Array.from(new Map(rows.map(row => [row.id, row])).values());
    const messagesByTicket = tickets.map((ticket: { id: string }) => ({
      ...ticket,
      messages: supportMessages.filter((message: { ticket_id: string }) => message.ticket_id === ticket.id)
    }));
    const payload = {
      format: "inmemori-account-export",
      version: 1,
      generatedAt: new Date().toISOString(),
      account: {
        id: user.id,
        email: user.email ?? null,
        createdAt: user.created_at ?? null,
        profile: profiles[0] ?? null
      },
      stories: memorials,
      orders,
      orderStatusHistory: orderEvents,
      mediaMetadata: media,
      renderJobs,
      timeCapsules: capsules,
      timeCapsuleHistory: capsuleEvents,
      familyRelationships: uniqueById([...familyOut, ...familyIn]),
      familyRelationshipHistory: uniqueEvents([...familyEventsOut, ...familyEventsIn]),
      supportRequests: messagesByTicket,
      qrPlateArtifacts: qrPlates,
      publicationConsents,
      publicationHistory,
      exportNotes: {
        includes: "Datos estructurados de la cuenta y de los recursos vinculados cuyo titular es esta cuenta.",
        mediaFilesIncluded: false,
        mediaFilesNote: "Este archivo contiene metadatos de fotografías, audios y videos, no los archivos binarios originales.",
        excluded: ["contraseñas", "tokens y secretos", "credenciales del proveedor de pago", "rutas internas de almacenamiento", "datos de otras cuentas"]
      }
    };
    const date = new Date().toISOString().slice(0, 10);
    return new NextResponse(JSON.stringify(payload, null, 2), {
      status: 200,
      headers: {
        ...NO_STORE,
        "Content-Type": "application/json; charset=utf-8",
        "Content-Disposition": `attachment; filename="inmemori-mis-datos-${date}.json"`
      }
    });
  } catch {
    return NextResponse.json({ error: "No se pudo preparar la exportación completa. Tus datos no fueron modificados; intentá nuevamente." }, { status: 503, headers: NO_STORE });
  }
}
