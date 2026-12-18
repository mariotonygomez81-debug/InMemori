import assert from "node:assert/strict";
import test from "node:test";
import { createMemorialAudioHandlers, type MemorialAudioHandlerDeps } from "../src/app/api/memorials/[id]/audio/route";

const memorialId = "11111111-1111-4111-8111-111111111111";
const trackId = "22222222-2222-4222-8222-222222222222";
const ownerId = "33333333-3333-4333-8333-333333333333";
const queueId = "44444444-4444-4444-8444-444444444444";

function fixture(options: {
  feature?: boolean;
  uploadError?: { message: string } | null;
  finalizeError?: { message: string } | null;
  reconcileStatus?: string;
  reconcileError?: { message: string } | null;
  retireError?: { message: string } | null;
} = {}) {
  const calls: Array<{ kind: string; name?: string; args?: unknown }> = [];
  const readyTrack = {
    id: trackId, mime_type: "audio/mpeg", byte_size: 1024 * 1024,
    is_selected: true, created_at: "2026-12-18T00:00:00Z",
    ready_at: "2026-12-18T00:00:01Z", status: options.reconcileStatus ?? "ready"
  };
  const admin = {
    from(table: string) {
      const query: Record<string, (...args: unknown[]) => unknown> = {};
      query.select = () => query;
      query.eq = () => query;
      query.order = async () => ({ data: [], error: null });
      query.maybeSingle = async () => {
        if (table === "memorials") return { data: { id: memorialId, user_id: ownerId, order_id: "order-1", is_preview_draft: true, is_public: false }, error: null };
        if (table === "orders") return { data: { id: "order-1", user_id: ownerId, status: "paid", amount_ars: 50000, plan_id: "plan-1", paid_at: "2026-12-18", mp_payment_id: "payment-1", mp_provider_status: "approved" }, error: null };
        if (table === "plans") return { data: { slug: "homenaje", price_ars: 50000, max_photos: 30, includes_ai_video: true }, error: null };
        calls.push({ kind: "reconcile" });
        return { data: options.reconcileError ? null : readyTrack, error: options.reconcileError ?? null };
      };
      return query;
    },
    rpc(name: string, args: unknown) {
      calls.push({ kind: "rpc", name, args });
      if (name === "reserve_memorial_audio_track") return {
        single: async () => ({ data: { track_id: trackId, storage_path: `${ownerId}/${memorialId}/${trackId}.mp3` }, error: null })
      };
      if (name === "finalize_memorial_audio_track") return Promise.resolve({ data: !options.finalizeError, error: options.finalizeError ?? null });
      if (name === "request_delete_memorial_audio_track") return Promise.resolve({ data: options.retireError ? null : queueId, error: options.retireError ?? null });
      throw new Error(`Unexpected RPC ${name}`);
    },
    storage: { from(bucket: string) { return {
      upload: async (path: string, _bytes: Buffer, config: unknown) => {
        calls.push({ kind: "upload", name: bucket, args: { path, config } });
        return { data: options.uploadError ? null : { path }, error: options.uploadError ?? null };
      }
    }; } }
  };
  const deps = {
    createUserClient: async () => ({ auth: { getUser: async () => ({ data: { user: { id: ownerId } }, error: null }) } }),
    createAdminClient: () => admin,
    isFeatureEnabled: () => options.feature ?? true,
    isPaidOrder: () => true,
    getCommercialPlan: () => ({ slug: "homenaje", priceArs: 50000, maxPhotos: 30 }),
    planIncludesVideo: () => true,
    isCrossSiteMutation: () => false,
    readRequestBytesLimited: async (request: Request, maxBytes: number) => {
      const bytes = new Uint8Array(await request.arrayBuffer());
      return bytes.byteLength > maxBytes ? { ok: false as const } : { ok: true as const, bytes };
    },
    validateMemorialAudioFile: () => ({ ok: true as const, mimeType: "audio/mpeg" as const, extension: "mp3", byteSize: 1024 * 1024, sha256: "a".repeat(64) })
  } as unknown as MemorialAudioHandlerDeps;
  return { handlers: createMemorialAudioHandlers(deps), calls };
}

function context() { return { params: { id: memorialId } }; }
async function uploadRequest() {
  const form = new FormData();
  const bytes = new Uint8Array(1024 * 1024);
  bytes.set([0xff, 0xfb, 0x90, 0x64]);
  form.append("file", new Blob([bytes], { type: "audio/mpeg" }), "track.mp3");
  return new Request("https://inmemori.test/api/memorials/" + memorialId + "/audio", {
    method: "POST", headers: { origin: "https://inmemori.test" }, body: form
  });
}

test("POST injecta reserva, upload no-overwrite, finalize y reconciliación en orden", async () => {
  const { handlers, calls } = fixture();
  const response = await handlers.POST(await uploadRequest(), context());
  assert.equal(response.status, 201);
  assert.deepEqual(calls.filter((call) => call.kind === "rpc" || call.kind === "upload" || call.kind === "reconcile").map((call) => call.name ?? call.kind), [
    "reserve_memorial_audio_track", "upload", "finalize_memorial_audio_track", "reconcile"
  ]);
  const upload = calls.find((call) => call.kind === "upload");
  assert.equal((upload?.args as { config: { upsert: boolean } }).config.upsert, false);
  const payload = await response.json() as { track: { id: string }; finalized: boolean };
  assert.equal(payload.track.id, trackId);
  assert.equal(payload.finalized, true);
});

test("POST conserva la reserva para reconciliación cuando Storage devuelve error", async () => {
  const { handlers, calls } = fixture({ uploadError: { message: "storage unavailable" } });
  const response = await handlers.POST(await uploadRequest(), context());
  assert.equal(response.status, 503);
  assert.equal(calls.filter((call) => call.kind === "rpc" && call.name === "reserve_memorial_audio_track").length, 1);
  assert.equal(calls.some((call) => call.kind === "rpc" && call.name === "finalize_memorial_audio_track"), false);
  assert.equal(calls.some((call) => call.kind === "reconcile"), false);
});

test("POST reconcilia una respuesta ambigua de finalize y solo confirma estado ready", async () => {
  const { handlers, calls } = fixture({ finalizeError: { message: "response lost" } });
  const response = await handlers.POST(await uploadRequest(), context());
  assert.equal(response.status, 201);
  assert.equal(calls.some((call) => call.kind === "reconcile"), true);
  const body = await response.json() as { finalized: boolean };
  assert.equal(body.finalized, false);
});

test("POST falla cerrado si la reconciliación no confirma ready", async () => {
  const { handlers } = fixture({ reconcileStatus: "pending" });
  const response = await handlers.POST(await uploadRequest(), context());
  assert.equal(response.status, 503);
});

test("DELETE solicita retiro por RPC y nunca elimina Storage desde el handler", async () => {
  const { handlers, calls } = fixture();
  const response = await handlers.DELETE(new Request(`https://inmemori.test/api/memorials/${memorialId}/audio?trackId=${trackId}`, {
    method: "DELETE", headers: { origin: "https://inmemori.test" }
  }), context());
  assert.equal(response.status, 202);
  assert.deepEqual(calls.filter((call) => call.kind === "rpc").map((call) => call.name), ["request_delete_memorial_audio_track"]);
  assert.equal(calls.some((call) => call.kind === "upload"), false);
});

test("DELETE traduce conflictos de retiro sin filtrar errores internos", async () => {
  const { handlers } = fixture({ retireError: { message: "MEMORIAL_AUDIO_TRACK_IN_USE internal details" } });
  const response = await handlers.DELETE(new Request(`https://inmemori.test/api/memorials/${memorialId}/audio?trackId=${trackId}`, {
    method: "DELETE", headers: { origin: "https://inmemori.test" }
  }), context());
  assert.equal(response.status, 409);
  assert.deepEqual(await response.json(), { error: "La pista está siendo utilizada por un trabajo activo." });
});

test("factory conserva feature gate y validación de identificador antes de acceder a clientes", async () => {
  const disabled = fixture({ feature: false });
  const response = await disabled.handlers.GET(new Request("https://inmemori.test"), context());
  assert.equal(response.status, 503);
  assert.equal(disabled.calls.length, 0);
  const enabled = fixture();
  const invalid = await enabled.handlers.GET(new Request("https://inmemori.test"), { params: { id: "invalid" } });
  assert.equal(invalid.status, 400);
  assert.equal(enabled.calls.length, 0);
});
