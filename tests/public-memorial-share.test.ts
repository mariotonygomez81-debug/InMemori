import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { copyMemorialLink, shareMemorialLink } from "../src/lib/memorial-share";

test("uses the native share sheet when the device supports it", async () => {
  let shared: ShareData | undefined;
  const result = await shareMemorialLink("https://inmemori.example/m/ana", "Ana", {
    share: async data => { shared = data; }
  });
  assert.equal(result, "shared");
  assert.equal(shared?.url, "https://inmemori.example/m/ana");
  assert.equal(shared?.title, "Homenaje a Ana");
});

test("uses story language when sharing a non-memorial public story", async () => {\n  let shared: ShareData | undefined;\n  const result = await shareMemorialLink("https://inmemori.example/m/ana", "Ana", {\n    share: async data => { shared = data; }\n  }, "historia");\n  assert.equal(result, "shared");\n  assert.equal(shared?.title, "Historia de Ana");\n  assert.equal(shared?.text, "Compartí este historia de InMemori.");\n});\n\ntest("uses story language when sharing a non-memorial public story", async () => {
  let shared: ShareData | undefined;
  const result = await shareMemorialLink("https://inmemori.example/m/ana", "Ana", {
    share: async data => { shared = data; }
  }, "historia");
  assert.equal(result, "shared");
  assert.equal(shared?.title, "Historia de Ana");
  assert.equal(shared?.text, "Compartí esta historia de InMemori.");
});

test("copies the public URL when native sharing is unavailable", async () => {
  let copied = "";
  const result = await shareMemorialLink("https://inmemori.example/m/ana", "Ana", {
    clipboard: { writeText: async value => { copied = value; } }
  });
  assert.equal(result, "copied");
  assert.equal(copied, "https://inmemori.example/m/ana");
});

test("does not copy after the visitor cancels the native share sheet", async () => {
  let copied = false;
  const result = await shareMemorialLink("https://inmemori.example/m/ana", "Ana", {
    share: async () => { throw Object.assign(new Error("cancelled"), { name: "AbortError" }); },
    clipboard: { writeText: async () => { copied = true; } }
  });
  assert.equal(result, "cancelled");
  assert.equal(copied, false);
});

test("exposes a manual-copy fallback when both browser sharing methods fail", async () => {
  const result = await shareMemorialLink("https://inmemori.example/m/ana", "Ana", {
    clipboard: { writeText: async () => { throw new Error("permission denied"); } }
  });
  assert.equal(result, "manual");
  assert.equal(await copyMemorialLink("https://inmemori.example/m/ana", {}), false);
});

test("public memorial renders share and copy actions without changing publication or privacy", () => {
  const page = readFileSync("src/app/m/[slug]/page.tsx", "utf8");
  const component = readFileSync("src/components/memorials/MemorialShareActions.tsx", "utf8");
  assert.match(page, /<MemorialShareActions title=\{memorial\.full_name\} \/>/);
  assert.match(component, /Compartir homenaje/);
  assert.match(component, /Compartir historia/);
  assert.match(page, /Historias digitales/);\n  assert.match(component, /Compartir historia/);\n  assert.match(page, /Historias digitales/);
  assert.match(component, /Copiar enlace/);
  assert.match(component, /aria-live="polite"/);
  assert.match(component, /Enlace público del homenaje/);
  assert.match(component, /Enlace público de la historia/);
  assert.doesNotMatch(component, /fetch\(|\/api\/|publish|consent/);
});
