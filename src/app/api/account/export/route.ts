import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";
export const revalidate = 0;
const NO_STORE = { "Cache-Control": "private, no-store, max-age=0, must-revalidate", Vary: "Cookie" };
const MAX_ROWS = 5000;
const PAGE_SIZE = 500;
const MEDIA_DOWNLOAD_TTL_SECONDS = 600;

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
    const [profiles, memorials, orders, tickets, notifications, biographyAiRequests, photoRestorationRequests, privacyRequests] = await Promise.all([
      readRows(admin.from("profiles").select("id,full_name,email,phone,role,created_at").eq("id", user.id), "profile"),
      readRows(admin.from("memorials").select("id,order_id,slug,category,story_purpose,life_status,full_name,birth_date,death_date,epitaph,biography_raw,biography_ai_enhanced,cover_photo_url,cemetery_name,grave_lat,grave_lng,grave_sector_notes,created_at,archived_at,is_preview_draft,is_public,published_at").eq("user_id", user.id).order("created_at", { ascending: true }), "memorials"),
      readRows(admin.from("orders").select("id,plan_id,status,amount_ars,commission_ars,shipping_data,tracking_code,tracking_carrier,tracking_url,created_at,paid_at,mp_provider_status,mp_payment_id,mp_preference_id").eq("user_id", user.id).order("created_at", { ascending: true }), "orders"),
      readRows(admin.from("support_tickets").select("id,subject,category,status,created_at,updated_at,last_activity_at").eq("user_id", user.id).order("created_at", { ascending: true }), "support_tickets"),
      readRows(admin.from("user_notifications").select("id,notification_type,title,body,href,created_at,read_at").eq("user_id", user.id).order("created_at", { ascending: true }), "user_notifications"),
      readRows(admin.from("biography_ai_requests").select("id,memorial_id,created_at").eq("user_id", user.id).order("created_at", { ascending: true }), "biography_ai_requests"),
      readRows(admin.from("photo_restoration_requests").select("id,memorial_id,media_id,consented,consent_version,consented_at,status,failure_code,created_at,completed_at").eq("user_id", user.id).order("created_at", { ascending: true }), "photo_restoration_requests"),
      readRows(admin.from("account_deletion_requests").select("id,consent_version,status,requested_at,updated_at,completed_at").eq("user_id", user.id).order("requested_at", { ascending: true }), "account_deletion_requests")
    ]);

    const memorialIds = memorials.map((row: { id: string }) => row.id);
    const orderIds = orders.map((row: { id: string }) => row.id);
    const ticketIds = tickets.map((row: { id: string }) => row.id);
    const privacyRequestIds = privacyRequests.map((row: { id: string }) => row.id);
    const privacyRequestHistory = privacyRequestIds.length
      ? await readRows(admin.from("account_deletion_request_events").select("id,event_type,created_at")
        .in("request_id", privacyRequestIds).order("created_at", { ascending: true }), "account_deletion_request_events")
      : [];
    const [media, renderJobs, capsules, capsuleEvents, orderEvents, supportMessages, familyOut, familyIn, familyEventsOut, familyEventsIn, qrPlates, publicationConsents, publicationHistory] = await Promise.all([
      memorialIds.length ? readRows(admin.from("media_items").select("id,memorial_id,storage_path,media_type,caption,sort_order,created_at,upload_status,mime_type,byte_size").eq("owner_id", user.id).in("memorial_id", memorialIds).order("created_at", { ascending: true }), "media_items") : [],
      memorialIds.length ? readRows(admin.from("render_jobs").select("id,memorial_id,status,progress,current_step,generated_video_storage_path,created_at,updated_at").in("memorial_id", memorialIds).order("created_at", { ascending: true }), "render_jobs") : [],
      memorialIds.length ? readRows(admin.from("time_capsules").select("id,memorial_id,title,message,unlock_date,release_status,public_release_enabled,public_consent_at,released_at,created_at,updated_at").eq("owner_id", user.id).in("memorial_id", memorialIds).order("created_at", { ascending: true }), "time_capsules") : [],
      memorialIds.length ? readRows(admin.from("time_capsule_events").select("capsule_id,memorial_id,event_type,event_at").eq("owner_id", user.id).in("memorial_id", memorialIds).order("event_at", { ascending: true }), "time_capsule_events") : [],
      orderIds.length ? readRows(admin.from("order_status_events").select("id,order_id,event_type,previous_status,status,occurred_at").in("order_id", orderIds).order("occurred_at", { ascending: true }), "order_status_events") : [],
      ticketIds.length ? readRows(admin.from("support_ticket_messages").select("id,ticket_id,sender_role,body,created_at").in("ticket_id", ticketIds).order("created_at", { ascending: true }), "support_ticket_messages") : [],
      memorialIds.length ? readRows(admin.from("memorial_family_links").select("id,requester_memorial_id,target_memorial_id,relationship_type,status,created_at,responded_at,revoked_at").in("requester_memorial_id", memorialIds), "family_links_out") : [],
      memorialIds.length ? readRows(admin.from("memorial_family_links").select("id,requester_memorial_id,target_memorial_id,relationship_type,status,created_at,responded_at,revoked_at").in("target_memorial_id", memorialIds), "family_links_in") : [],
      memorialIds.length ? readRows(admin.from("memorial_family_link_events").select("id,link_id,requester_memorial_id,target_memorial_id,event_type,created_at").in("requester_memorial_id", memorialIds), "family_events_out") : [],
      memorialIds.length ? readRows(admin.from("memorial_family_link_events").select("id,link_id,requester_memorial_id,target_memorial_id,event_type,created_at").in("target_memorial_id", memorialIds), "family_events_in") : [],
      memorialIds.length ? readRows(admin.from("memorial_qr_plates").select("id,memorial_id,order_id,storage_bucket,stl_path,svg_path,created_at,triangle_count,volume_mm3,qr_matrix_modules,geometry").in("memorial_id", memorialIds), "qr_plates") : [],
      memorialIds.length ? readRows(admin.from("memorial_publications").select("memorial_id,consent_version,consent_at,revoked_at,show_birth_date,show_death_date,show_epitaph,show_biography,show_cemetery,show_gps,show_sector_notes,public_photo_ids,show_family_tree,family_tree_consent_at,show_life_status,life_status_consent_version,life_status_consent_at").eq("owner_id", user.id).in("memorial_id", memorialIds), "publication_consents") : [],
      memorialIds.length ? readRows(admin.from("memorial_publication_events").select("id,memorial_id,event_type,consent_version,event_data,created_at").eq("owner_id", user.id).in("memorial_id", memorialIds).order("created_at", { ascending: true }), "publication_history") : []
    ]);

    const audioTracks = memorialIds.length
      ? await readRows(admin.from("memorial_audio_tracks")
        .select("id,memorial_id,storage_path,mime_type,byte_size,created_at")
        .eq("owner_id", user.id).in("memorial_id", memorialIds).eq("status", "ready")
        .order("created_at", { ascending: true }), "memorial_audio_tracks")
      : [];
    const downloadName = (kind: string, id: string, extension: string) =>
      "inmemori-" + kind + "-" + id.slice(0, 8) + "." + extension;
    const extensionForMime = (mimeType: string, fallback: string) => ({
      "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp",
      "audio/mpeg": "mp3", "audio/mp4": "m4a", "audio/aac": "aac",
      "audio/wav": "wav", "audio/ogg": "ogg", "audio/flac": "flac",
      "video/mp4": "mp4"
    } as Record<string, string>)[mimeType] ?? fallback;
    const signedDownload = async (bucket: string, storagePath: string, fileName: string) => {
      const { data, error } = await admin.storage.from(bucket).createSignedUrl(
        storagePath, MEDIA_DOWNLOAD_TTL_SECONDS, { download: fileName }
      );
      if (error || !data?.signedUrl) throw new Error("EXPORT_MEDIA_SIGNING_FAILED");
      return data.signedUrl;
    };
    // Start the expiry clock before signing the first URL; using the later export timestamp overstates link lifetime.
    const mediaDownloadLinksGeneratedAt = new Date().toISOString();
    const mediaDownloads = await Promise.all([
      ...media.filter((item: any) => item.media_type === "photo" && item.upload_status === "ready")
        .map(async (item: any) => {
          const fileName = downloadName("foto", item.id, extensionForMime(item.mime_type, "img"));
          return {
            id: item.id, memorialId: item.memorial_id, type: "photo", fileName,
            mimeType: item.mime_type, byteSize: item.byte_size, createdAt: item.created_at,
            url: await signedDownload("memorial-uploads", item.storage_path, fileName)
          };
        }),
      ...audioTracks.map(async (item: any) => {
        const fileName = downloadName("audio", item.id, extensionForMime(item.mime_type, "audio"));
        return {
          id: item.id, memorialId: item.memorial_id, type: "audio", fileName,
          mimeType: item.mime_type, byteSize: item.byte_size, createdAt: item.created_at,
          url: await signedDownload("memorial-audio", item.storage_path, fileName)
        };
      }),
      ...renderJobs.filter((item: any) => item.status === "completed" && typeof item.generated_video_storage_path === "string")
        .map(async (item: any) => {
          const fileName = downloadName("video", item.id, "mp4");
          return {
            id: item.id, memorialId: item.memorial_id, type: "video", fileName,
            mimeType: "video/mp4", byteSize: null, createdAt: item.created_at,
            url: await signedDownload("memorial-videos", item.generated_video_storage_path, fileName)
          };
        }),
      ...qrPlates.flatMap((item: any) => [
        { id: item.id + "-stl", memorialId: item.memorial_id, type: "qr_stl", fileName: downloadName("placa", item.id, "stl"), mimeType: "model/stl", createdAt: item.created_at, path: item.stl_path, bucket: item.storage_bucket },
        { id: item.id + "-svg", memorialId: item.memorial_id, type: "qr_svg", fileName: downloadName("placa", item.id, "svg"), mimeType: "image/svg+xml", createdAt: item.created_at, path: item.svg_path, bucket: item.storage_bucket }
      ]).map(async item => ({
        id: item.id, memorialId: item.memorialId, type: item.type, fileName: item.fileName,
        mimeType: item.mimeType, byteSize: null, createdAt: item.createdAt,
        url: await signedDownload(item.bucket, item.path, item.fileName)
      }))
    ]);
    const safeMediaMetadata = media.map(({ storage_path: _storagePath, ...item }: any) => item);
    const safeRenderJobs = renderJobs.map(({ generated_video_storage_path: _videoPath, ...item }: any) => item);
    const safeQrPlates = qrPlates.map(({ storage_bucket: _bucket, stl_path: _stlPath, svg_path: _svgPath, ...item }: any) => item);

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
      mediaMetadata: safeMediaMetadata,
      mediaDownloads,
      mediaDownloadLinksGeneratedAt,
      mediaDownloadExpiresInSeconds: MEDIA_DOWNLOAD_TTL_SECONDS,
      renderJobs: safeRenderJobs,
      timeCapsules: capsules,
      timeCapsuleHistory: capsuleEvents,
      familyRelationships: uniqueById([...familyOut, ...familyIn]),
      familyRelationshipHistory: uniqueEvents([...familyEventsOut, ...familyEventsIn]),
      supportRequests: messagesByTicket,
      notifications,
      biographyAiRequests,
      photoRestorationRequests,
      privacyRequests,
      privacyRequestHistory,
      qrPlateArtifacts: safeQrPlates,
      publicationConsents,
      publicationHistory,
      exportNotes: {
        includes: "Datos estructurados de la cuenta, notificaciones, solicitudes de privacidad, registros de consentimiento y recursos vinculados cuyo titular es esta cuenta.",
        mediaFilesIncluded: false,
        mediaDownloadLinksIncluded: true,
        mediaDownloadExpiresInSeconds: MEDIA_DOWNLOAD_TTL_SECONDS,
        mediaFilesNote: "Los archivos binarios no se incrustan en el JSON. mediaDownloads contiene enlaces de descarga temporales (10 minutos) para fotos, pistas de audio, videos MP4 y artefactos QR STL/SVG disponibles.",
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
