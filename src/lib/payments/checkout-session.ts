const CHECKOUT_KEY_PREFIX = "inmemori:checkout:idempotency:";
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export interface CheckoutIdempotencyStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

function storageKey(plan: string, scope?: string): string {
  return CHECKOUT_KEY_PREFIX + plan + (scope ? ":" + scope : "");
}

export function getCheckoutIdempotencyKey(
  plan: string,
  storage: CheckoutIdempotencyStorage,
  createKey: () => string,
  scope?: string
): string {
  let created: string | null = null;
  try {
    const existing = storage.getItem(storageKey(plan, scope));
    if (existing && UUID_PATTERN.test(existing)) return existing;
    created = createKey();
    storage.setItem(storageKey(plan, scope), created);
    return created;
  } catch {
    return created ?? createKey();
  }
}

export function clearCheckoutIdempotencyKey(
  plan: string,
  storage: CheckoutIdempotencyStorage,
  scope?: string
): void {
  try { storage.removeItem(storageKey(plan, scope)); } catch { /* session storage is optional */ }
}
