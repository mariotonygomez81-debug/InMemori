import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read=(path:string)=>readFileSync(path,"utf8");

test("public condolence reports are private, bounded and only refer to approved public messages",()=>{
 const sql=read("supabase/migrations/059_public_condolence_reports.sql");
 assert.match(sql,/create table public\.condolence_reports/);
 assert.match(sql,/enable row level security/);
 assert.match(sql,/revoke all on public\.condolence_reports from public,anon,authenticated/);
 assert.match(sql,/unique\s*\(condolence_id,report_key\)/);
 assert.match(sql,/regexp_replace\(coalesce\(p_details/);
 assert.match(sql,/moderation_status='approved' and is_approved=true/);
 assert.match(sql,/show_condolences=true and p\.condolences_consent_at is not null/);
 assert.match(sql,/v_message_count>=5 or v_memorial_count>=30/);
 assert.match(sql,/r\.last_request_id=p_request_id/);
 assert.match(sql,/admin_audit_events/);
 assert.match(sql,/CONDOLENCE_REPORT_REQUEST_CONFLICT/);
 assert.match(sql,/resolution_reason is null or resolution_reason in \('reviewed'/);
 assert.match(sql,/select m\.slug,c\.author_name,c\.message,c\.created_at,c\.candle_lit,c\.id/);
 assert.doesNotMatch(sql,/drop table public\.condolences|delete from public\.condolences/);
});

test("public report API validates strict bounded fields and returns no reported content",()=>{
 const api=read("src/app/api/public/memorials/[slug]/condolence-reports/route.ts");
 assert.match(api,/condolenceId: z\.string\(\)\.uuid\(\)/);
 assert.match(api,/reportKey: z\.string\(\)\.uuid\(\)/);
 assert.match(api,/z\.enum\(\["spam","harassment","personal_information","impersonation","other"\]\)/);
 assert.match(api,/readJsonBodyLimited\(request, 4096\)/);
 assert.match(api,/submit_public_condolence_report/);
 assert.match(api,/status: data\?\.status \?\? "open"/);
 assert.doesNotMatch(api,/author_name|message: data|\.from\("condolences"\)/);
});

test("admin report review is authenticated, CSRF-protected, versioned and audited",()=>{
 const api=read("src/app/api/admin/condolence-reports/route.ts");
 const sql=read("supabase/migrations/059_public_condolence_reports.sql");
 assert.match(api,/getAdminContext\(\)/);
 assert.match(api,/isCrossSiteMutation\(request\)/);
 assert.match(api,/expectedVersion: z\.number\(\)/);
 assert.match(api,/requestId: z\.string\(\)\.uuid\(\)/);
 assert.match(api,/resolve_public_condolence_report/);
 assert.match(api,/\["reviewed","no_action","duplicate","insufficient_information"\]/);
 assert.match(sql,/g\.scope in \('operations','global'\)/);
 assert.match(sql,/version=version\+1/);
 assert.match(sql,/public_condolence_report\.'\|\|p_decision/);
});

test("public condolence cards offer a retry-safe reporting form without changing family moderation",()=>{
 const card=read("src/components/memorials/PublicCondolenceBook.tsx");
 const form=read("src/components/memorials/ReportPublicCondolence.tsx");
 const page=read("src/app/m/[slug]/page.tsx");
 assert.match(card,/ReportPublicCondolence/);
 assert.match(card,/id: string/);
 assert.match(form,/sessionStorage/);
 assert.match(form,/reportKey/);
 assert.match(form,/Denunciar este mensaje/);
 assert.match(form,/Enviar denuncia/);
 assert.match(page,/public_memorial_condolences/);
 assert.match(page,/select\("id,author_name,message,created_at,candle_lit"\)/);
 assert.doesNotMatch(form,/DELETE|moderate_public_condolence|storage\.from/);
});

test("admin moderation inbox only reviews reports and does not override owner publication controls",()=>{
 const panel=read("src/components/admin/CondolenceReportPanel.tsx");
 const consoleUi=read("src/components/admin/AdminConsole.tsx");
 assert.match(consoleUi,/CondolenceReportPanel/);
 assert.match(consoleUi,/\["moderation","Denuncias"\]/);
 assert.match(panel,/Marcar revisada/);
 assert.match(panel,/Descartar denuncia/);
 assert.match(panel,/no se ocultará ni eliminará automáticamente/);
 assert.match(panel,/expectedVersion:report\.version/);
 assert.match(panel,/requestId:crypto\.randomUUID\(\)/);
 assert.doesNotMatch(panel,/DELETE|delete_public_condolence|moderate_public_condolence/);
});
