# B2B post-settlement commission exception reconciliation

## Intent
Close the gap between payment exception handling and the B2B commission ledger. Hito 201 records refunds, partial refunds and chargebacks after payment approval while preserving fulfillment and already-settled commissions. Hitos 202–205 fence render, private YouTube and fulfillment operations when payment is no longer verified. The remaining gap is visibility and auditable review when one of those payment exceptions arrives after the order's commission has already been settled.

The feature creates a separate, append-only exception case for each provider event that affects an already-settled B2B order. An authorized platform administrator can record either a documented commission adjustment or a documented decision that no adjustment is required.

## Goals
- Automatically capture an exception case when a refund, partial refund or chargeback event is inserted for an order that already has a partner_commission_settlement_items row.
- Preserve exact snapshots from the immutable settlement item: partner, settlement and settled commission amount.
- Give operations/global administrators a paginated inbox of pending and reviewed cases.
- Allow one immutable review per provider event: adjustment_recorded (append a separate positive ARS adjustment amount, reason code, external reference and optional note) or no_adjustment_required (append a reason explaining why no adjustment is recorded).
- Serialize reviews by order and cap the sum of documented adjustments across all cases for that order at the original settled commission.
- Keep the original settlement header, settlement item, order commission snapshot and provider event immutable.
- Provide auditable, server-only SQL RPCs and a mobile-friendly admin UI inside the existing B2B commission workspace.

## Non-goals and anti-goals
- No money transfer, refund, recovery, payout, automatic deduction or automatic offset of a future settlement.
- No automatic calculation of a partial-refund commission amount: the webhook payload currently does not provide a separately verified refund amount. An administrator must enter the amount based on external evidence.
- No rewriting or deletion of a settlement, settlement item, order commission snapshot, payment event or prior review.
- No partner-facing financial adjustment balance in this stage.
- No remote Supabase migration, Storage write, Render change, deploy, provider operation or new paid resource.

The UI and API must call the amount a documented adjustment, never a recovered amount or completed transfer. A recorded adjustment is an internal reconciliation entry only.

## Existing behavior and constraints
- Migration 075 stores provider statuses refunded, partially_refunded and charged_back in payment_webhook_events and updates the order provider status without reversing historical fulfillment or commission.
- Migration 045 owns the immutable settlement header/items and admin_record_partner_commission_settlement; migration 069 pages eligible orders and settlement history.
- admin_record_partner_commission_settlement requires an approved payment, and migration 069 excludes any order already present in settlement items. Therefore a later payment exception is not eligible for a second settlement, but its original settlement currently has no dedicated review case.
- render-queue-tests.yml already applies the disposable migration chain through 079, including the prerequisites for payment-state fencing. Extend that existing PostgreSQL CI path for migration 080 and its integration tests.

## Approaches considered
1. Rewrite or reverse the original settlement/order commission. Rejected: it destroys the historical record, conflicts with Hito 201, and risks changing amounts that were already transferred externally.
2. Track only a UI warning from payment webhook events. Rejected: it has no durable review decision or separate adjustment ledger, and can be lost from the operational workflow.
3. Append-only event case plus separate adjustment/review records (chosen). A database trigger captures settled-order exceptions from the existing webhook journal. Server-only RPCs list cases and record one review per event. Adjustments are separate immutable rows with a cumulative cap. This preserves the original ledger and does not move money.

## Data model
Migration 080_partner_commission_post_settlement_exceptions.sql creates:
- partner_commission_exception_cases: one immutable row per payment_webhook_events.id, only when the event is a refund/partial refund/chargeback and the order already has a settled commission item. It stores order_id, partner_id, settlement_id, settled_commission_ars, provider_status and created_at.
- partner_commission_exception_adjustments: at most one immutable adjustment per case; positive adjustment_ars, reason_code, external reference, optional notes, actor and timestamp.
- partner_commission_exception_reviews: at most one immutable decision per case; decision adjustment_recorded or no_adjustment_required, a mandatory explanation, optional link to the adjustment, actor and timestamp.

All three tables are private, RLS-enabled and inaccessible to anon/authenticated clients. Mutation is possible only through server-only service_role RPCs. Append-only triggers reject UPDATE and DELETE.

A trigger on payment_webhook_events inserts the case in the same transaction as the webhook journal entry. It does nothing for unpartnered or not-yet-settled orders. The unique payment_event_id makes capture idempotent.

## RPC and API behavior
- admin_list_partner_commission_exception_cases(p_actor_id uuid, p_offset integer, p_status text) returns 50 rows plus hasMore/nextOffset, newest first. It includes plan, partner, order, settlement, provider status, original commission, review decision and adjustment amount.
- admin_review_partner_commission_exception_case(p_actor_id uuid, p_case_id uuid, p_decision text, p_adjustment_ars bigint, p_reason_code text, p_reference text, p_notes text) verifies an active admin grant with operations or global scope. It locks the case and order, rejects a second review, validates the selected decision and ensures cumulative documented adjustments for the order do not exceed the settled commission snapshot. It writes the adjustment (when selected), review and admin_audit_events row atomically.
- GET /api/admin/commissions/exceptions?offset=0&status=pending|reviewed|all and POST /api/admin/commissions/exceptions expose only the RPCs, with strict Zod schemas, bounded bodies and private no-store headers.

## UI behavior
Add a focused PartnerCommissionExceptionInbox to the existing admin B2B commission workspace. Show pending/reviewed filters, provider exception, partner, order, settlement reference, original settled commission, documented adjustment total and review decision. Pending cases offer:
- Registrar ajuste documentado: amount in ARS, reason category, external reference and optional note.
- Revisar sin ajuste: mandatory explanation.

After a successful review, reload the current page and update the case state. Include loading, empty, error/retry, busy and load-more states. Explain prominently that InMemori does not transfer, recover or automatically offset money.

## Security and concurrency
- Derive the actor from getAdminContext; never accept an actor ID from the browser.
- SQL RPCs independently verify active admin scope; grant execution only to service_role.
- Lock the order row while checking cumulative adjustments so two concurrent reviews cannot exceed the original commission.
- Enforce one review and one adjustment per case with unique constraints.
- Preserve the source event and settlement snapshots; no public reads or client writes.
- Use Cache-Control: private, no-store and Vary: Cookie.

## Verification
- PostgreSQL integration tests cover event capture/idempotency, settled vs unsettled orders, refund types, admin scope, review decisions, amount limits across multiple cases, concurrency, append-only behavior and grants.
- Application contract tests cover API validation, server-only RPC usage, admin UI states and explicit no-money-movement copy.
- Extend render-queue-tests.yml to apply migration 080 after 079 in disposable PostgreSQL and run the new integration suite.
- Rely only on automatic CI; no local tests, manual workflow runs or remote migrations.


## Cierre técnico y verificación — 2026-12-27
- La firma implementada usa `p_adjustment_ars bigint`, alineada con el tipo de importe ARS de PostgreSQL.
- CI del SHA `e24e5c72fc36d40a9240e823ed0d6bf1057d15ea`: 7/7 pull_request + 3/3 push SUCCESS; aplicación 440/440, TypeScript estricto, ESLint y pruebas PostgreSQL B2B SUCCESS.
- Las revisiones son append-only y la suma por orden se serializa con lock de la orden. Los importes son documentación manual, no una transferencia ni un cálculo derivado del evento del proveedor.
- Sin migración remota ni pruebas locales; la migración 080 se validó solo en PostgreSQL efímero de CI.
