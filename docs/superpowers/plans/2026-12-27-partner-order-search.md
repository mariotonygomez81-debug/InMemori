# Hito 217 — Partner order history search Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox syntax for tracking.

**Goal:** Make partner order history search cover all matching orders across the full server-paginated result set.

**Architecture:** Extend the existing partner overview endpoint with a bounded query parameter. Resolve matching plan IDs with a bounded catalog lookup, combine them with a complete order UUID match, and apply the result alongside the authenticated partner and status filters before pagination. Debounce the UI and carry the applied query through subsequent pages.

**Tech Stack:** Next.js App Router, TypeScript, Supabase query builder, React client component, Node contract tests.

**Spec:** docs/superpowers/specs/2026-12-27-partner-order-search-design.md

## Global Constraints
- Keep account types Usuario and Administrador de la plataforma; partner remains a commercial relationship.
- Derive partner identity from auth.getUser() and preserve partner_id = user.id.
- No remote Supabase/Storage writes, migrations, Render changes, deploys, manual workflows, local tests, new dependencies or costs.
- Keep main untouched and PR #1 Draft/open/unmerged.
- Leave Prompt Maestro de Mejoras Futuras untouched.

## Review Focus
- Search over 100 characters: reject with HTTP 400.
- LIKE metacharacters: treat user text literally.
- UUID input: match only a complete canonical UUID; do not cast UUID columns or add schema changes.
- Partner isolation: every orders query remains scoped to authenticated user.id.
- Pagination and stale requests: preserve applied query and discard obsolete responses.

---

### Task 1: API and contract tests
**Files:** Modify src/app/api/partner/overview/route.ts; test tests/partner-portal.test.ts.
- [x] Add bounded, trimmed q validation.
- [x] Resolve matching plan IDs and combine them with complete UUID matches.
- [x] Apply search and status before stable ordering and page range.
- [x] Keep partner scope derived from the authenticated user.

### Task 2: Partner order history UI
**Files:** Modify src/components/partners/PartnerOrderHistory.tsx.
- [x] Debounce search input by 350 ms and reload page zero.
- [x] Preserve the applied query through load-more.
- [x] Disable pagination while an edited query is pending.
- [x] Keep request-version protection against stale responses.
- [x] Replace the previous local-only search with server results and clarify complete-UUID semantics.

### Task 3: Documentation and verification
**Files:** This spec/plan and the three governing documents.
- [x] Add API/UI contract assertions.
- [x] Observe automatic CI for the final functional SHA; do not start workflows manually.
- [x] Record exact workflow counts and conclusions, or explicitly state when CI is unavailable.
- [x] Update PR #1 body and verify main/PR state.

## Final verification evidence
- Functional SHA: `94c40a3b0a392a3146fdebbc2212b42479d3e75f`.
- 7/7 pull_request and 2/2 push workflows SUCCESS.
- Application suite 434/434 PASS; TypeScript strict SUCCESS; ESLint 0 errors / 5 pre-existing warnings; npm audit 0 vulnerabilities.
- Disposable PostgreSQL migration chain, Render queue/supervisor/PostgreSQL integration, worker supervisor, private audio validation, read-only memorial video inventory and static Docker runtime contract SUCCESS.
- Intermediate CI found and exposed a TypeScript `never[]` inference issue and a stale Hito 216 signature assertion; both corrected. No local tests or manual workflow runs.
- Self-review only; no independent reviewer/subagent available.
