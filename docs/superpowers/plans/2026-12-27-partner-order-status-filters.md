# Hito 216 — Partner order status filters Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox syntax for tracking.

**Goal:** Make partner order status filtering cover the full server-paginated history.

**Architecture:** Extend the existing partner overview GET endpoint with a closed status enum and apply it to the partner-scoped orders query before pagination. Update the existing order-history component to reload page zero on filter changes and carry the selected status through subsequent pages, guarding against stale responses.

**Tech Stack:** Next.js App Router, TypeScript, Supabase query builder, React client component, Node test contracts.

**Spec:** `docs/superpowers/specs/2026-12-27-partner-order-status-filters-design.md`

## Global Constraints
- Keep account types Usuario and Administrador de la plataforma; partner remains a commercial relationship.
- Derive partner identity from `auth.getUser()` and preserve `partner_id = user.id`.
- No remote Supabase/Storage writes, migrations, Render changes, deploys, manual workflows, local tests, new dependencies or costs.
- Keep `main` untouched and PR #1 Draft/open/unmerged.
- Leave Prompt Maestro de Mejoras Futuras untouched.

## Review Focus
- Unknown status: reject with HTTP 400 before reading order rows.
- Partner isolation: never accept partner identity from request parameters.
- Pagination: preserve status on every page and apply filter before range.
- Stale requests: older load-more responses cannot overwrite a newer selected status.
- Search: preserve the existing explicitly local query behavior.

---

### Task 1: API contract
**Files:** Modify `src/app/api/partner/overview/route.ts`; test `tests/partner-portal.test.ts`.
- [x] Add closed status enum and reject unknown values.
- [x] Apply status equality to the authenticated partner query before stable ordering/range.
- [x] Keep unfiltered behavior for dashboard overview and non-order sections.

### Task 2: Partner order history UI
**Files:** Modify `src/components/partners/PartnerOrderHistory.tsx`.
- [x] Request the first page when status changes and update the server total.
- [x] Carry status in load-more requests.
- [x] Ignore stale success/error/finally paths using a request version.
- [x] Clarify that text search is limited to loaded records.

### Task 3: Verification and records
**Files:** This spec/plan and the three governing documents.
- [x] Add contract assertions before the implementation commits.
- [x] Inspect final API/UI/test source and automatic workflow status.
- [x] Record that automatic CI did not return runs for the new commits; no local or manual execution was performed.


## Final verification evidence
- Functional HEAD `9c286a37dad7da91b4e868805d9e83a7da27a492`: 7/7 pull_request and 2/2 push workflows SUCCESS.
- App suite 433/433 PASS; strict TypeScript SUCCESS; ESLint 0 errors / 5 pre-existing warnings; npm audit 0 vulnerabilities.
- Disposable migration chain, queue/render/PostgreSQL integration, supervisor, private audio, read-only video inventory, and static Docker contract workflows SUCCESS.
- The test-only commit had no observable isolated RED run. Final CI included and passed the added contracts. No local tests or manually triggered workflows.
