import { readFileSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";
import assert from "node:assert/strict";

const read = (path: string) => readFileSync(join(process.cwd(), path), "utf8");

test("account export requires a real authenticated session and scopes every data query to the owner", () => {
  const route = read("src/app/api/account/export/route.ts");
  assert.match(route, /session\.auth\.getUser\(\)/);
  assert.match(route, /if \(authError \|\| !user\)/);
  assert.match(route, /\.eq\("id", user\.id\)/);
  assert.match(route, /\.eq\("user_id", user\.id\)/);
  assert.match(route, /tracking_carrier,tracking_url/);
  assert.match(route, /\.eq\("owner_id", user\.id\)/);
  assert.match(route, /\.in\("memorial_id", memorialIds\)/);
  assert.match(route, /\.in\("order_id", orderIds\)/);
  assert.match(route, /\.in\("ticket_id", ticketIds\)/);
  assert.match(route, /\.in\("requester_memorial_id", memorialIds\)/);
  assert.match(route, /\.in\("target_memorial_id", memorialIds\)/);
});

test("account export contains the linked structured data and fails closed on incomplete reads", () => {
  const route = read("src/app/api/account/export/route.ts");
  for (const section of ["stories: memorials","orders,","orderStatusHistory","mediaMetadata","renderJobs","timeCapsules","familyRelationships","supportRequests","qrPlateArtifacts","publicationConsents","publicationHistory"]) assert.ok(route.includes(section), section);
  assert.match(route, /MAX_ROWS = 5000/);
  assert.match(route, /PAGE_SIZE = 500/);
  assert.match(route, /for \(let offset = 0; offset < MAX_ROWS; offset \+= PAGE_SIZE\)/);
  assert.match(route, /EXPORT_LIMIT_REACHED/);
  assert.match(route, /EXPORT_READ_FAILED/);
  assert.match(route, /Tus datos no fueron modificados/);
  assert.match(route, /Content-Disposition/);
  assert.match(route, /private, no-store/);
});

test("account export never serializes storage paths, access pins, secrets or provider credentials", () => {
  const route = read("src/app/api/account/export/route.ts");
  assert.match(route, /safeMediaMetadata = media\.map\(\(\{ storage_path: _storagePath/);
  assert.match(route, /safeQrPlates = qrPlates\.map\(\(\{ storage_bucket: _bucket, stl_path: _stlPath, svg_path: _svgPath/);
  assert.match(route, /safeRenderJobs = renderJobs\.map\(\(\{ generated_video_storage_path: _videoPath/);
  assert.match(route, /renderJobs: safeRenderJobs/);
  assert.match(route, /mediaFilesIncluded: false/);
  assert.match(route, /mediaDownloadLinksIncluded: true/);
  assert.match(route, /rutas internas de almacenamiento/);
  assert.doesNotMatch(route, /access_pin|SUPABASE_SERVICE_ROLE_KEY|access_token|refresh_token|webhook_secret/i);
});

test("account export creates expiring owner-scoped download links for private original media and QR artifacts", () => {
  const route = read("src/app/api/account/export/route.ts");
  assert.match(route, /MEDIA_DOWNLOAD_TTL_SECONDS = 600/);
  assert.match(route, /\.eq\("owner_id", user\.id\)/);
  assert.match(route, /\.eq\("status", "ready"\)/);
  assert.match(route, /signedDownload\("memorial-uploads"/);
  assert.match(route, /signedDownload\("memorial-audio"/);
  assert.match(route, /signedDownload\("memorial-videos"/);
  assert.match(route, /item\.storage_bucket/);
  assert.match(route, /createSignedUrl\(/);
  assert.match(route, /mediaDownloads,/);
  assert.doesNotMatch(route, /mediaDownloads:[\s\S]{0,500}storage_path/);
});

test("account settings offer a user-initiated JSON download with accessible progress and errors", () => {
  const component = read("src/components/auth/AccountDataExport.tsx");
  const dashboard = read("src/app/dashboard/page.tsx");
  assert.match(dashboard, /AccountDataExport/);
  assert.match(component, /fetch\("\/api\/account\/export"/);
  assert.match(component, /cache: "no-store"/);
  assert.match(component, /anchor\.download/);
  assert.match(component, /role="status"/);
  assert.match(component, /role="alert"/);
  assert.match(component, /enlaces privados que vencen a los 10 minutos/);
  assert.match(component, /mediaDownloads\.map/);
  assert.match(component, /target="_blank" rel="noopener noreferrer"/);
});


test("account export includes owner-scoped notifications, AI consent audits and privacy request history", () => {
  const route = read("src/app/api/account/export/route.ts");
  assert.match(route, /admin\.from\("user_notifications"\)[\s\S]{0,250}\.eq\("user_id", user\.id\)/);
  assert.match(route, /admin\.from\("biography_ai_requests"\)[\s\S]{0,250}\.eq\("user_id", user\.id\)/);
  assert.match(route, /admin\.from\("photo_restoration_requests"\)[\s\S]{0,300}\.eq\("user_id", user\.id\)/);
  assert.match(route, /admin\.from\("account_deletion_requests"\)[\s\S]{0,250}\.eq\("user_id", user\.id\)/);
  assert.match(route, /admin\.from\("account_deletion_request_events"\)[\s\S]{0,300}\.in\("request_id", privacyRequestIds\)/);
  for (const section of ["notifications,","biographyAiRequests,","photoRestorationRequests,","privacyRequests,","privacyRequestHistory,"]) {
    assert.ok(route.includes(section), section);
  }
  assert.match(route, /consent_version,consented_at,status,failure_code/);
  assert.match(route, /select\("id,event_type,created_at"\)/);
  assert.doesNotMatch(route, /requester_email_sha256|provider_payload|SUPABASE_SERVICE_ROLE_KEY|access_token|refresh_token/i);
});


test("Hito 250 makes temporary account export media links expire visibly and prevents stale downloads", () => {
  const component = read("src/components/auth/AccountDataExport.tsx");
  assert.match(component, /mediaDownloadExpiresInSeconds/);
  assert.match(component, /mediaDownloadLinksGeneratedAt/);
  assert.match(component, /setInterval\(\(\) => setNow\(Date\.now\(\)\), 1000\)/);
  assert.match(component, /role="timer"/);
  assert.match(component, /Vencen en \{remainingLabel\}/);
  assert.match(component, /mediaExpired\s*\?\s*<span/);
  assert.match(component, /Enlace vencido/);
  assert.match(component, /Preparar nuevos enlaces/);
  assert.match(component, /mediaExpired \? "Preparar nuevos enlaces"/);
  assert.match(component, /setMediaExpiresAt\(links\.length \? expiresAt : null\)/);
});
