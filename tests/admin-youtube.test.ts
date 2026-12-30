import { readFileSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";
import assert from "node:assert/strict";

const read = (path: string) => readFileSync(join(process.cwd(), path), "utf8");

test("admin YouTube retry is server-only, authorized, state-limited and audited", () => {
  const sql = read("supabase/migrations/046_admin_youtube_upload_retry.sql");
  assert.match(sql, /create or replace function public\.admin_retry_youtube_upload/);
  assert.match(sql, /access_level = 'admin' and scope = 'operations'/);
  const unified = read("supabase/migrations/054_unified_account_types_and_partner_relationships.sql");
  assert.match(unified,/access_level = ''admin''/);
  assert.match(unified,/pg_get_functiondef/);
  assert.match(sql, /youtube_upload_status <> 'error'/);
  assert.match(sql, /generated_video_storage_path is null/);
  assert.match(sql, /youtube_upload_status = 'retry'/);
  assert.match(sql, /youtube_upload_attempts = 0/);
  assert.match(sql, /youtube_video_id is not null/);
  assert.match(sql, /youtube\.upload\.retry_requested/);
  assert.match(sql, /to service_role/);
  assert.match(sql, /from public, anon, authenticated/);
});

test("admin YouTube API exposes only safe metadata and uses an audited retry RPC", () => {
  const api = read("src/app/api/admin/videos/route.ts");
  assert.match(api, /getAdminContext\(\)/);
  assert.match(api, /safeRenderError/);
  assert.match(api, /safeError/);
  assert.match(api, /admin_retry_youtube_upload/);
  assert.match(api, /readJsonBodyLimited/);
  assert.doesNotMatch(api, /SUPABASE_SERVICE_ROLE_KEY|YOUTUBE_REFRESH_TOKEN|storage\.from/);
});

test("admin YouTube panel shows private status, errors and retry without rendering again", () => {
  const panel = read("src/components/admin/YoutubeVideoManagementPanel.tsx");
  const consoleUi = read("src/components/admin/AdminConsole.tsx");
  assert.match(panel, /Producción multimedia y videos YouTube/);
  assert.match(panel, /Requiere intervención/);
  assert.match(panel, /Reintentar subida/);
  assert.match(panel, /no se genera un render nuevo/);
  assert.match(panel, /Cualquier persona con el enlace puede verlas/);
  assert.match(consoleUi, /Videos YouTube/);
  assert.match(consoleUi, /YoutubeVideoManagementPanel/);
});

test("YouTube worker keeps resumable unlisted upload and marker reconciliation", () => {
  const worker = read("workers/youtube_upload_worker.py");
  assert.match(worker, /resumable=True/);
  assert.match(worker, /privacyStatus[\s\S]*unlisted/);
  assert.match(worker, /find_existing_video/);
  assert.match(worker, /complete_youtube_upload/);
  assert.doesNotMatch(worker, /videos\(\)\.update/);
});


test("admin multimedia panel summarizes real render and private-upload states with readable labels", () => {
  const panel = read("src/components/admin/YoutubeVideoManagementPanel.tsx");
  assert.match(panel, /Producción multimedia y videos YouTube/);
  assert.match(panel, /Renders en proceso/);
  assert.match(panel, /Renders fallidos/);
  assert.match(panel, /Sincronizaciones activas/);
  assert.match(panel, /Errores de sincronización/);
  assert.match(panel, /Videos sincronizados/);
  assert.match(panel, /Render completado/);
  assert.match(panel, /Requiere intervención/);
  assert.match(panel, /Estado de render no reconocido/);
  assert.match(panel, /Estado de sincronización no reconocido/);
  assert.match(panel, /aria-valuenow/);
  assert.match(panel, /Seguimiento paginado y filtrado en servidor de renders/);
});

test("admin multimedia refresh discards stale responses and hides unconfirmed old data", () => {
  const panel = read("src/components/admin/YoutubeVideoManagementPanel.tsx");
  assert.match(panel, /const loadVersion = useRef\(0\)/);
  assert.match(panel, /const version = \+\+loadVersion\.current/);
  assert.match(panel, /if \(version !== loadVersion\.current\) return/);
  assert.match(panel, /setJobs\(\[\]\)/);
  assert.match(panel, /Los datos anteriores se ocultaron/);
  assert.match(panel, /cache: "no-store"/);
});

test("admin multimedia filters use server-side render and YouTube status queries and existing audited retry POST", () => {
  const panel = read("src/components/admin/YoutubeVideoManagementPanel.tsx");
  const api = read("src/app/api/admin/videos/route.ts");
  assert.match(panel, /params\.set\("status", youtubeFilter\)/);
  assert.match(panel, /\/api\/admin\/videos\?\$\{params\.toString\(\)\}/);
  assert.match(panel, /\/api\/admin\/videos/);
  assert.match(panel, /body: JSON\.stringify\(\{ jobId \}\)/);
  assert.match(panel, /retryInFlight\.current\.has\(jobId\)/);
  assert.match(panel, /retryInFlight\.current\.add\(jobId\)/);
  assert.match(panel, /retryInFlight\.current\.delete\(jobId\)/);
  assert.match(api, /admin_retry_youtube_upload/);
  assert.match(api, /youtube_upload_status/);
  assert.match(api, /allowedRenderStatuses/);
  assert.match(api, /params.get\("renderStatus"\)/);
  assert.match(api, /query.eq\("status", renderStatus\)/);
  assert.match(api, /Estado de render inválido/);
  assert.match(panel, /params.set\("renderStatus", renderFilter\)/);
  assert.match(panel, /renderFilter, youtubeFilter/);
  assert.match(panel, /const visibleJobs = jobs/);
  assert.match(panel, /no se genera un render nuevo/);
  assert.match(panel, /videos privados anteriores conservan su privacidad/);
});


test("render upload review uses the existing global-admin scope and readable recovery states", () => {
  const api = read("src/app/api/admin/render-upload-reviews/route.ts");
  const panel = read("src/components/admin/RenderUploadReviewPanel.tsx");
  assert.match(api, /context\.access\.scope !== "global"/);
  assert.match(panel, /Coincidencia exacta · revisión manual/);
  assert.match(panel, /Contenido diferente · revisión manual/);
  assert.match(panel, /Objeto no encontrado en la última consulta/);
  assert.match(panel, /Carga verificada/);
  assert.match(panel, /Revisado · evidencia conservada/);
  assert.match(panel, /administrador con alcance global vigente/);
  assert.doesNotMatch(panel, /superadministrador/i);
});


test("admin multimedia includes render jobs without private MP4 and exposes only safe recovery metadata", () => {
  const api = read("src/app/api/admin/videos/route.ts");
  const panel = read("src/components/admin/YoutubeVideoManagementPanel.tsx");
  assert.match(api, /error_log,render_attempts,render_next_attempt_at/);
  assert.match(api, /safeRenderError/);
  assert.match(api, /detalles técnicos están protegidos/);
  assert.ok(!api.includes('.not("generated_video_storage_path"'));
  assert.ok(panel.includes("incluidos los trabajos que todavía no tienen MP4 privado"));
  assert.ok(panel.includes("Intentos (render / YouTube)"));
  assert.ok(panel.includes("Próximo render:"));
  assert.ok(panel.includes("job.render_error"));
});


test("admin multimedia inventory paginates with a stable server-side cursor and no-store metadata", () => {
  const api = read("src/app/api/admin/videos/route.ts");
  const panel = read("src/components/admin/YoutubeVideoManagementPanel.tsx");
  assert.match(api, /const PAGE_SIZE = 100/);
  assert.match(api, /const MAX_OFFSET = 100_000/);
  assert.match(api, /\.order\("updated_at", \{ ascending: false \}\)[\s\S]*?\.order\("id", \{ ascending: false \}\)/);
  assert.match(api, /\.range\(offset, offset \+ PAGE_SIZE\)/);
  assert.match(api, /\.slice\(0, PAGE_SIZE\)/);
  assert.match(api, /hasMore, nextOffset/);
  assert.match(api, /Number\.isSafeInteger\(offset\)/);
  assert.match(api, /private, no-store/);
  assert.match(panel, /new URLSearchParams\(\{ offset: String\(offset\) \}\)/);
  assert.match(panel, /setJobs\(current =>/);
  assert.match(panel, /known\.has\(job\.id\)/);
  assert.match(panel, /Los trabajos ya cargados se conservaron/);
  assert.match(panel, /Cargar más trabajos/);
  assert.match(panel, /result\.page\?\.hasMore/);
});

test("admin multimedia pagination never changes private YouTube policy or creates automatic retries", () => {
  const api = read("src/app/api/admin/videos/route.ts");
  const panel = read("src/components/admin/YoutubeVideoManagementPanel.tsx");
  assert.match(api, /privacy|privateHeaders/);
  assert.match(api, /admin_retry_youtube_upload/);
  assert.match(panel, /onClick=\{\(\) => void retry\(job\.id\)\}/);
  assert.match(panel, /retryInFlight\.current\.has\(jobId\)/);
  assert.doesNotMatch(panel, /setInterval|setTimeout|automaticRetry|autoRetry/);
});


test("admin YouTube retry is blocked in the database and UI when payment requires manual review", () => {
  const sql = read("supabase/migrations/078_fence_admin_youtube_retry_on_payment.sql");
  const api = read("src/app/api/admin/videos/route.ts");
  const panel = read("src/components/admin/YoutubeVideoManagementPanel.tsx");
  assert.match(sql, /render_job_has_verified_payment\(p_job_id\)/);
  assert.match(sql, /YOUTUBE_ADMIN_RETRY_PAYMENT_NOT_VERIFIED/);
  assert.match(sql, /for update/);
  assert.match(sql, /youtube\.upload\.retry_requested/);
  assert.match(api, /YOUTUBE_ADMIN_RETRY_PAYMENT_NOT_VERIFIED/);
  assert.match(panel, /PAYMENT_REQUIRES_MANUAL_REVIEW/);
  assert.match(panel, /reintento bloqueado/);
});

test("owner approval is explicit, owner-scoped, payment-checked and required by the YouTube claim fence", () => {
  const sql = read("supabase/migrations/20261230170000_youtube_owner_upload_approval.sql");
  const api = read("src/app/api/memorials/[id]/youtube-approval/route.ts");
  const ownerUi = read("src/components/memorials/RenderMemorialPanel.tsx");
  const worker = read("workers/youtube_upload_worker.py");
  assert.match(sql, /youtube_owner_approved_at/);
  assert.match(sql, /youtube_owner_approved_by/);
  assert.match(sql, /m\.user_id=p_actor_id/);
  assert.match(sql, /render_job_has_verified_payment\(p_job_id\)/);
  assert.match(sql, /for update of rj/);
  assert.match(sql, /youtube_owner_approved_at is not null/);
  assert.match(sql, /youtube_confirmed_privacy into memorial_uuid,video_privacy/);
  assert.match(sql, /youtube_video_privacy=video_privacy/);
  assert.match(sql, /revoke all on function public\.approve_youtube_upload\(uuid,uuid\) from public,anon,authenticated/);
  assert.match(sql, /grant execute on function public\.approve_youtube_upload\(uuid,uuid\) to service_role/);
  assert.match(api, /auth\.getUser\(\)/);
  assert.match(api, /\.eq\("user_id", user\.id\)/);
  assert.match(api, /approve_youtube_upload/);
  assert.match(ownerUi, /Aprobar envío a YouTube/);
  assert.match(ownerUi, /youtube-approval/);
  assert.match(ownerUi, /youtube_owner_approved_at/);
  assert.ok(ownerUi.includes("disabled={busy || previewBusy || !previewUrl}"));
  assert.match(worker, /approval_required/);
});


test("owner approval UI distinguishes durable approval from YouTube upload lifecycle and handles invalid timestamps", () => {
  const ownerUi = read("src/components/memorials/RenderMemorialPanel.tsx");
  assert.match(ownerUi, /function formatOwnerApprovalDate/);
  assert.match(ownerUi, /Number\.isNaN\(date\.getTime\(\)\)/);
  assert.match(ownerUi, /function ownerApprovalStatusMessage/);
  assert.match(ownerUi, /La subida está en curso/);
  assert.match(ownerUi, /La subida terminó/);
  assert.match(ownerUi, /Tu aprobación se conserva/);
  assert.match(ownerUi, /<time dateTime=\{job\.youtube_owner_approved_at\}>/);
  assert.match(ownerUi, /Aprobación registrada/);
});
