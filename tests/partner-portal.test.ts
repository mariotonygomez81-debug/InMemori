import test from "node:test";
import assert from "node:assert/strict";
import { clearPartnerCounterOrderIdempotencyKey, getPartnerCounterOrderIdempotencyKey, partnerCounterIntakeSchema, summarizePartnerOrders } from "../src/lib/partners";
import { readFileSync } from "node:fs";

test("counter intake requires a customer reference and explicit consent for contact data", () => {
  const base = { plan: "homenaje", idempotencyKey: "4c46f3b9-1d80-4d34-9f2a-4e9f5b2e0f88", expectedPriceArs: 62000 };
  assert.equal(partnerCounterIntakeSchema.safeParse({ ...base, customerName: "Ana" }).success, true);
  assert.equal(partnerCounterIntakeSchema.safeParse({ ...base, customerContact: "ana@example.test" }).success, false);
  assert.equal(partnerCounterIntakeSchema.safeParse({ ...base, customerContact: "ana@example.test", contactConsent: true }).success, true);
  assert.equal(partnerCounterIntakeSchema.safeParse({ ...base, amountArs: 1, customerName: "Ana" }).success, false);
  assert.equal(partnerCounterIntakeSchema.safeParse(({ plan: base.plan, idempotencyKey: base.idempotencyKey, customerName: "Ana" }) as unknown).success, false);
  assert.equal(partnerCounterIntakeSchema.safeParse({ ...base, commissionRate: 0.9, customerName: "Ana" }).success, false);
  assert.equal(partnerCounterIntakeSchema.safeParse({ ...base, customerName: "Ana", customerNote: "x".repeat(501) }).success, false);
});

test("partner metrics count sales and accrued commissions only after paid state", () => {
  const result = summarizePartnerOrders([
    { status: "draft", amount_ars: 35000, commission_ars: 0 },
    { status: "pending_payment", amount_ars: 50000, commission_ars: 0 },
    { status: "paid", amount_ars: 70000, commission_ars: 14000 },
    { status: "shipped", amount_ars: 35000, commission_ars: 7000 }
  ]);
  assert.deepEqual(result, {
    orderCount: 4, paidOrderCount: 2, paidSalesArs: 105000, accruedCommissionArs: 21000,
    settledCommissionArs: 0, pendingCommissionArs: 21000
  });
  assert.deepEqual(summarizePartnerOrders([
    { status: "paid", amount_ars: 50000, commission_ars: 10000 },
    { status: "shipped", amount_ars: 50000, commission_ars: 10000 }
  ], 12000), {
    orderCount: 2, paidOrderCount: 2, paidSalesArs: 100000,
    accruedCommissionArs: 20000, settledCommissionArs: 12000, pendingCommissionArs: 8000
  });
});

test("counter-order retries reuse a session key scoped to the selected plan", () => {
  const values = new Map<string, string>();
  const storage = {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => { values.set(key, value); },
    removeItem: (key: string) => { values.delete(key); }
  };
  const first = getPartnerCounterOrderIdempotencyKey("homenaje", storage, () => "4c46f3b9-1d80-4d34-9f2a-4e9f5b2e0f88");
  const afterReload = getPartnerCounterOrderIdempotencyKey("homenaje", storage, () => { throw new Error("must reuse saved key"); });
  const otherPlan = getPartnerCounterOrderIdempotencyKey("legado", storage, () => "5c46f3b9-1d80-4d34-9f2a-4e9f5b2e0f88");
  assert.equal(first, afterReload);
  assert.notEqual(first, otherPlan);
  clearPartnerCounterOrderIdempotencyKey("homenaje", storage);
  assert.equal(values.has("inmemori:partner-counter-order:idempotency:homenaje"), false);
});

test("counter-order client retains idempotency on ambiguous failures and clears after definitive outcomes", () => {
  const component = readFileSync("src/components/partners/CounterOrderForm.tsx", "utf8");
  assert.ok(component.includes("getPartnerCounterOrderIdempotencyKey(plan, window.sessionStorage"));
  assert.ok(component.includes("clearPartnerCounterOrderIdempotencyKey(plan, window.sessionStorage)"));
  assert.ok(component.includes("if (response.status < 500)"));
  assert.ok(component.includes("fallbackKeys[plan]"));
  assert.ok(component.includes("setFallbackKeys((current) => ({ ...current, [plan]: idempotencyKey }))"));
  assert.ok(component.includes("Reintentá sin cambiar los datos para evitar duplicar el pedido."));
});

test("counter-order server rejects idempotency-key reuse when any intake content changes", () => {
  const route = readFileSync("src/app/api/partner/counter-orders/route.ts", "utf8");
  for (const field of ["customer_name", "customer_contact", "contact_consent", "customer_note"]) {
    assert.ok(route.includes("existing." + field + " !== payload." + field));
  }
  assert.ok(route.includes("status: 409"));
});

test("partner counter orders use current database prices and display the same catalog", () => {
  const route = readFileSync("src/app/api/partner/counter-orders/route.ts", "utf8");
  const page = readFileSync("src/app/partner/page.tsx", "utf8");
  const form = readFileSync("src/components/partners/CounterOrderForm.tsx", "utf8");
  assert.match(route, /const catalogPrice = Number\(dbPlan\.price_ars\)/);
  assert.match(route, /amount_ars: catalogPrice/);
  assert.match(route, /catalogPrice !== parsed\.data\.expectedPriceArs/);
  assert.match(form, /expectedPriceArs: plans\.find/);
  assert.match(form, /router\.refresh\(\)/);
  assert.match(page, /mergeCommercialCatalogPrices\(catalogRows/);
  assert.match(page, /CounterOrderForm plans=\{catalogPlans\}/);
  assert.match(form, /money\(item\.priceArs\)/);
  assert.doesNotMatch(form, /\$35\.000|\$50\.000|\$70\.000/);
});


test("partner portal histories are paginated, stably ordered and scoped to the authenticated active partner", () => {
  const page = readFileSync("src/app/partner/page.tsx", "utf8");
  const api = readFileSync("src/app/api/partner/overview/route.ts", "utf8");
  const orders = readFileSync("src/components/partners/PartnerOrderHistory.tsx", "utf8");
  const intakes = readFileSync("src/components/partners/PartnerCounterIntakeHistory.tsx", "utf8");
  const settlements = readFileSync("src/components/partners/PartnerSettlementHistory.tsx", "utf8");
  assert.match(page, /\.range\(0, PAGE_SIZE\)/);
  assert.match(page, /count: "exact"/);
  assert.match(page, /initialOrderPage/);
  assert.match(page, /initialIntakePage/);
  assert.match(page, /initialSettlementPage/);
  assert.match(page, /<PartnerSettlementHistory/);
  assert.doesNotMatch(page, /\.limit\(100\)/);
  assert.match(api, /auth\.getUser\(\)/);
  assert.match(api, /\.eq\("user_id", user\.id\)\.eq\("active", true\)/);
  assert.match(api, /\.eq\("partner_id", user\.id\)/);
  assert.match(api, /\.range\(offset, offset \+ PAGE_SIZE\)/);
  assert.match(api, /\.order\("created_at", \{ ascending: false \}\)\.order\("id", \{ ascending: false \}\)/);
  assert.match(api, /MAX_OFFSET = 100000/);
  assert.match(api, /parseOffset\(url\.searchParams\.get\("offset"\)\)/);
  assert.match(api, /offset <= MAX_OFFSET/);
  assert.match(api, /sections\.includes\(rawSection as Section\)/);
  assert.match(api, /"Cache-Control": "private, no-store/);
  assert.match(api, /"Vary": "Cookie"/);
  assert.match(orders, /Cargar más órdenes/);
  assert.match(orders, /setLoadedOrders\(current =>/);
  assert.match(intakes, /Cargar más pedidos de mostrador/);
  assert.match(intakes, /PartnerClaimLink/);
  assert.match(settlements, /Cargar más liquidaciones/);
  assert.match(settlements, /item\.reference/);
  assert.match(settlements, /item\.total_ars/);
});


test("partner order status filters are validated and applied before server pagination", () => {
  const api = readFileSync("src/app/api/partner/overview/route.ts", "utf8");
  const orders = readFileSync("src/components/partners/PartnerOrderHistory.tsx", "utf8");
  assert.match(api, /const ORDER_STATUSES = \["all", "draft", "pending_payment", "paid", "queued_render", "ready_to_print", "printed", "shipped"\]/);
  assert.match(api, /rawSection === "orders" && !ORDER_STATUSES\.includes\(rawStatus as typeof ORDER_STATUSES\[number\]\)/);
  assert.match(api, /const queryOrders = async \(status: typeof ORDER_STATUSES\[number\] = "all"/);
  assert.match(api, /queryOrders\(rawStatus as typeof ORDER_STATUSES\[number\], rawSearch\)/);
  assert.match(api, /if \(status !== "all"\) query = query\.eq\("status", status\)/);
  assert.match(orders, /new URLSearchParams\(\{ section: "orders", offset: "0", status: nextStatus \}\)/);
  assert.match(orders, /new URLSearchParams\(\{ section: "orders", offset: String\(nextOffset\), status \}\)/);
  assert.match(orders, /function changeStatus\(nextStatus: string\)/);
  assert.match(orders, /requestVersion\.current/);
  assert.doesNotMatch(orders, /order\.status === status/);
});

test("partner order search is validated and applied server-side before pagination", () => {
  const api = readFileSync("src/app/api/partner/overview/route.ts", "utf8");
  const orders = readFileSync("src/components/partners/PartnerOrderHistory.tsx", "utf8");
  assert.match(api, /rawSearch\.length > 100/);
  assert.match(api, /searchParams\.get\("q"\)/);
  assert.match(api, /\.from\("plans"\)\.select\("id"\)[\s\S]*?\.ilike\("name"/);
  assert.match(api, /\.eq\("partner_id", user\.id\)/);
  assert.match(api, /\.or\(conditions\.join\(","\)\)/);
  assert.match(api, /\.range\(offset, offset \+ PAGE_SIZE\)/);
  assert.match(orders, /setTimeout\(\(\) =>/);
  assert.match(orders, /params\.set\("q", nextQuery\)/);
  assert.match(orders, /params\.set\("q", appliedQuery\)/);
  assert.match(orders, /maxLength=\{100\}/);
  assert.match(orders, /requestVersion\.current/);
  assert.doesNotMatch(orders, /loadedOrders\.filter/);
  assert.match(api, /query = query\.eq\("id", "00000000-0000-0000-0000-000000000000"\)/);
});
