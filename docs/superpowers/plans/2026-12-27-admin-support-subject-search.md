# Admin Support Subject Search Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (- [ ] ) syntax for tracking.

**Goal:** Allow platform administrators to find support conversations by subject without losing server-side status filtering or pagination.

**Architecture:** Extend the existing admin support list GET endpoint with a bounded optional q parameter and a literal-safe case-insensitive subject pattern. Add a submit-driven search form to SupportInbox; the current request-sequence guard and pagination flow remain the source of truth.

**Tech Stack:** Next.js App Router, TypeScript, React, Supabase JS v2 PostgREST builder, Node test runner via tsx.

**Spec:** docs/superpowers/specs/2026-12-27-admin-support-subject-search-design.md

## Global Constraints
- Use the existing chore/reproducible-npm-lock branch only.
- Keep main at its current SHA; PR #1 stays open, Draft and unmerged.
- No local tests, Docker, manual Actions, deployments, Render changes, remote Supabase/Storage writes or migrations.
- Keep cost zero and add no dependency, service, environment or resource.
- Preserve two account types and current active-admin grant checks.
- Preserve private/no-store responses, bounded pages of 50, stable ordering and append-only support messages.
- Do not change the owner-facing support center or the future-improvements prompt.

## Review Focus
- Empty or whitespace-only q: must behave as no filter.
- 101+ characters: reject before issuing a database query.
- LIKE metacharacters %, _, and backslash: must be literal, not broaden the search.
- Status plus q plus offset: all filters must be applied before range pagination.
- Search result excludes the selected ticket: the UI must reconcile selection to a current result and ignore stale responses.

---

### Task 1: Search normalization and regression contracts

**Files:** Create src/lib/support/search.ts; modify tests/support-center.test.ts.

**Interfaces:** normalizeSupportSubjectQuery(value: string | null): { query: string | null; invalid: boolean }; buildSupportSubjectPattern(query: string): string.

- [x] Write failing tests first: null and whitespace normalize to no filter; trimmed input '  Funeral familiar  ' becomes 'Funeral familiar'; 100 chars accepted and 101 invalid; pattern for '100%_\\path' becomes '%100\\%\\_\\\\path%'.
- [x] Add route/UI contracts: GET validates q, invokes helper, applies .ilike('subject', pattern) before range; SupportInbox sends q on first and subsequent pages and exposes accessible submit/clear controls.
- [x] Observe RED in automatic CI by committing only tests. Expected failure: missing helper and route/UI contracts. Do not start or rerun workflows manually.
- [x] Implement normalization with trim; null/empty means no filter; reject over 100 characters.
- [x] Escape backslash first, then percent and underscore, with a literal backslash escape prefix; wrap pattern in % wildcards.

### Task 2: Server-side admin search

**Files:** Modify src/app/api/admin/support/tickets/route.ts; tests/support-center.test.ts.

- [x] Parse q after admin authorization and alongside status/offset.
- [x] Return HTTP 400 for invalid length without querying support_tickets.
- [x] Apply status filter and .ilike('subject', pattern) before stable ordering and .range().
- [x] Keep no-store, PAGE_SIZE and MAX_OFFSET unchanged.

### Task 3: Search controls and pagination continuity

**Files:** Modify src/components/admin/SupportInbox.tsx; tests/support-center.test.ts.

- [x] Add controlled draft search state and applied search state.
- [x] Add accessible form label, submit button and clear action.
- [x] Include q on first-page and load-more requests while retaining current status.
- [x] Reset list/offset/selection on new search; preserve current requestId stale-response guard.
- [x] Verify automatic CI, inspect logs for exact test count, TypeScript and ESLint.

### Task 4: Review and close
- [x] Review API/component diff for authorization, query escaping, pagination ordering, stale-response handling and accessibility.
- [x] Record any independent review limitation honestly; no reviewer subagent is available in this session.
- [x] Append Hito 213 to Prompt Maestro V6, Historial Maestro and UI/UX prompt; do not edit the future-improvements prompt.
- [x] Update PR #1 body and verify final HEAD, unchanged main, open Draft PR, and automatic CI.
- [x] Keep project progress at 95% unless the work establishes a material, end-to-end product milestone.

## Completion record — 2026-12-27

- Implementation and test HEAD: ffcabb1c113881d12f03a547c105195626a337d5.
- RED: test-only commit d090a4e3ccb9c8fe40aa13f88112c9b26ce65782 failed TypeScript because the expected helper had not been created.
- The first implementation CI passed TypeScript but exposed one static test expectation that did not match the exact .ilike builder call; the assertion was corrected to the real helper invocation without relaxing behavior.
- Final GREEN CI: 7/7 pull_request + 3/3 push workflows SUCCESS; 427/427 application tests PASS; TypeScript SUCCESS; ESLint 0 errors / 5 pre-existing warnings outside modified files; npm audit 0 vulnerabilities.
- Existing migration CI used a disposable PostgreSQL container and passed; no local tests or manual workflows. No remote Supabase/Storage writes or migrations.
- No independent reviewer/subagent tool was available; the implementer self-reviewed the complete diff for authorization, literal wildcard escaping, filters-before-pagination, pagination continuity, stale-response invalidation and accessible controls.
- No deployment, Render/AutoDeploy changes, provider action, dependency, resource or cost. main unchanged; PR #1 open, Draft and unmerged.
- Progress remains 95%, manual and provisional.
