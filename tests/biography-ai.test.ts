import test from "node:test";
import assert from "node:assert/strict";
import { biographyGenerateSchema, biographySaveSchema, biographyProviderHttpStatus, extractGeminiBiography, buildBiographyPrompt, planIncludesAiBiography } from "../src/lib/biography-ai";

test("all paid tiers inherit biography AI from the commercial catalog", () => {
  assert.equal(planIncludesAiBiography("esencial"), true);
  assert.equal(planIncludesAiBiography("homenaje"), true);
  assert.equal(planIncludesAiBiography("legado"), true);
  assert.equal(planIncludesAiBiography("unknown"), false);
});

test("generation requires explicit consent and bounded source text", () => {
  const sourceBiography = "Fue una persona generosa, querida por su familia y siempre dispuesta a ayudar a sus amigos.";
  assert.equal(biographyGenerateSchema.safeParse({ sourceBiography, consent: true }).success, true);
  assert.equal(biographyGenerateSchema.safeParse({ sourceBiography, consent: false }).success, false);
  assert.equal(biographyGenerateSchema.safeParse({ sourceBiography, consent: true, user_id: "forged" }).success, false);
  assert.equal(biographyGenerateSchema.safeParse({ sourceBiography: "corto", consent: true }).success, false);
  assert.equal(biographyGenerateSchema.safeParse({ sourceBiography: "x".repeat(5001), consent: true }).success, false);
});

test("reviewed biography is bounded and prompt forbids invented facts", () => {
  assert.equal(biographySaveSchema.safeParse({ biography: "Una historia extensa, amorosa y llena de recuerdos compartidos por quienes la conocieron." }).success, true);
  assert.equal(biographySaveSchema.safeParse({ biography: "breve" }).success, false);
  const prompt = buildBiographyPrompt("Texto fuente de la familia", "María", "person");
  assert.match(prompt, /no inventes detalles/i);
  assert.match(prompt, /Texto aportado por la familia/);
});

test("provider failures are mapped safely and malformed Gemini payloads are rejected", () => {
  assert.equal(biographyProviderHttpStatus(429), 429);
  assert.equal(biographyProviderHttpStatus(503), 503);
  assert.equal(biographyProviderHttpStatus(400), 502);
  assert.equal(extractGeminiBiography({ candidates: [{ content: { parts: [{ text: "Una biografía respetuosa, basada en los recuerdos compartidos por la familia." }] } }] }), "Una biografía respetuosa, basada en los recuerdos compartidos por la familia.");
  assert.equal(extractGeminiBiography({ candidates: [] }), null);
  assert.equal(extractGeminiBiography({ candidates: [{ content: { parts: [{ text: "corta" }] } }] }), null);
});
