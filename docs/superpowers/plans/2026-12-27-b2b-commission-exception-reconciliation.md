# B2B Post-Settlement Commission Exception Reconciliation Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox syntax for tracking.

**Goal:** Capture post-settlement payment exceptions as immutable B2B cases and let platform administrators document a bounded adjustment or a no-adjustment decision without changing the original settlement or moving money.

**Architecture:** Migration 080 adds an event-triggered case journal, separate append-only adjustment/review tables, and server-only list/review RPCs. A dedicated admin API and inbox component expose those RPCs; PostgreSQL integration tests prove atomicity, authorization, idempotency and cumulative caps.

**Tech Stack:** PostgreSQL/Supabase SQL, Next.js App Router, TypeScript, Zod, React, Supabase JS, GitHub Actions disposable PostgreSQL, Python unittest/psycopg2, node:test.

**Spec:** docs/superpowers/specs/2026-12-27-b2b-commission-exception-reconciliation-design.md

## Global Constraints
- Never rewrite or delete settlement headers/items, order commission snapshots or provider events.
- No transfer, refund, recovery, automatic deduction or future-settlement offset.
- Partial-refund adjustment amounts are manually entered from external evidence; never infer them from the webhook's full payment amount.
- Only active admin grants with operations or global scope may review.
- All new tables are private, RLS-enabled, append-only and server-only.
- No remote Supabase migration/Storage write, Render change, deploy, provider operation, local tests or manual workflows.
- Preserve main, PR #1 Draft/unmerged, and the existing two account types.

## Review Focus
- Duplicate provider event: exactly one case; duplicate webhook is harmless.
- Exception before settlement: no case and no future settlement eligibility.
- Multiple exception events for one settled order: separate cases, but cumulative adjustment cannot exceed the original settled commission.
- Concurrent reviews on different cases for the same order: row lock serializes cap validation.
- No-adjustment decision: requires a reason and creates no adjustment row.
- Revoked/non-admin actor: rejected by SQL even if the API was bypassed.
- A review cannot be edited or deleted after insertion.

---

### Task 1: Capture settled-order exception cases in migration 080

**Files:**
- Create: supabase/migrations/080_partner_commission_post_settlement_exceptions.sql
- Modify: .github/workflows/render-queue-tests.yml
- Test: workers/tests/test_partner_commission_exception_adjustments_postgres.py

**Interfaces:**
- Trigger source: payment_webhook_events(id, order_id, provider_status, processing_result).
- Settlement snapshot source: partner_commission_settlement_items(order_id, settlement_id, partner_id, commission_ars).
- Case identity: unique payment_event_id.

- [x] Write PostgreSQL tests for settled refund/partial-refund/chargeback case capture, duplicate event idempotency and no case for unsettled orders.
- [x] Implement private partner_commission_exception_cases with FK/snapshot constraints and append-only trigger.
- [x] Add AFTER INSERT trigger on payment_webhook_events; capture only exception results with an existing settlement item.
- [x] Add migration 080 to the disposable render-queue migration chain and run the integration test in CI.

### Task 2: Add immutable review and adjustment ledger

**Files:**
- Modify: supabase/migrations/080_partner_commission_post_settlement_exceptions.sql
- Test: workers/tests/test_partner_commission_exception_adjustments_postgres.py

**Interfaces:**
- Tables: partner_commission_exception_adjustments, partner_commission_exception_reviews.
- Decisions: adjustment_recorded or no_adjustment_required.
- Reasons: full_refund, partial_refund, chargeback, other.

- [x] Test valid adjustment, mandatory no-adjustment reason, one review per case, per-order cumulative cap, concurrent cap enforcement and server-only grants.
- [x] Add append-only adjustment/review tables and immutable triggers.
- [x] Implement admin_review_partner_commission_exception_case; lock case and order, recheck active admin scope, insert adjustment/review/audit atomically.
- [x] Verify original settlement total/items and order commission remain unchanged after review.

### Task 3: Add paginated administrative read RPC and API

**Files:**
- Modify: supabase/migrations/080_partner_commission_post_settlement_exceptions.sql
- Create: src/app/api/admin/commissions/exceptions/route.ts
- Test: tests/partner-commission-exceptions.test.ts

**Interfaces:**
- RPC: admin_list_partner_commission_exception_cases(p_actor_id uuid,p_offset integer,p_status text).
- GET: /api/admin/commissions/exceptions?offset=0&status=all|pending|reviewed.
- POST: /api/admin/commissions/exceptions with caseId, decision, optional adjustmentArs, reasonCode, reference, notes.

- [x] Test invalid offsets/status, unauthorized API calls, strict body schema and no-store headers.
- [x] Implement 50-row stable pagination and list RPC with derived review/adjustment state.
- [x] Implement API GET/POST using getAdminContext, bounded JSON, strict Zod validation and exact RPC arguments.
- [x] Map known SQL errors to 400/403/404/409 without leaking database details.

### Task 4: Build the B2B exception inbox UI

**Files:**
- Create: src/components/admin/PartnerCommissionExceptionInbox.tsx
- Modify: src/components/admin/PartnerCommissionSettlementPanel.tsx
- Test: tests/partner-commission-exceptions.test.ts

- [x] Add accessible all/pending/reviewed filters, paginated list and explicit loading/empty/error/retry states.
- [x] Add adjustment form with amount, reason, external reference and note; add no-adjustment review with mandatory explanation.
- [x] Preserve the explicit message that this records an internal adjustment only and does not transfer/recover/offset money.
- [x] Reload the case after success; prevent duplicate submits and stale responses.

### Task 5: Full CI and append-only project documentation

**Files:**
- Modify: .github/workflows/render-queue-tests.yml
- Modify: docs/INMEMORI_PROMPT_MAESTRO_V6_ELITE.md
- Modify: docs/HISTORIAL_MAESTRO_INMEMORI.md
- Modify: docs/PROMPT_MAESTRO_DISENO_UI_UX_INMEMORI_V3.md
- Modify: PR #1 body

- [x] Verify automatic CI on the functional SHA: PostgreSQL migration/integration, app tests, TypeScript and ESLint.
- [x] Verify main unchanged, PR #1 open/Draft/unmerged and no remote operations.
- [x] Append Hito 219 results to the three allowed documents; do not modify Prompt Maestro de Mejoras Futuras.
- [x] Report exact CI evidence, limitations, remaining production gates and manual global estimate.


## Ejecución y cierre — 2026-12-27
- Implementados y versionados los cinco bloques: migración/captura de casos; ledger append-only de ajustes/revisiones; RPC/API administrativa; bandeja UI en el espacio de comisiones; inventario de seguridad y documentación.
- SHA funcional verificado: `e24e5c72fc36d40a9240e823ed0d6bf1057d15ea`. CI final: 7/7 workflows pull_request y 3/3 push SUCCESS; aplicación 440/440, TypeScript estricto, ESLint, integración PostgreSQL B2B, cadena de migraciones desechable y contratos de worker/Docker SUCCESS.
- Los fallos iniciales de CI identificaron referencias JOIN ambiguas, firma bigint, inventario de rutas y expectativas textuales; se corrigieron en los commits siguientes y el SHA final quedó verde.
- No se ejecutaron pruebas locales ni workflows manuales. No se aplicó migración en Supabase remoto ni se hicieron operaciones de pagos/proveedores.
- Limitación: no hay verificación en producción porque despliegue y escrituras remotas continúan prohibidos. PR #1 permanece Draft y sin merge.
