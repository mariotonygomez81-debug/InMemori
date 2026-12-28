import { readFileSync } from "node:fs";
import test from "node:test";
import assert from "node:assert/strict";

const read = (path: string) => readFileSync(new URL("../" + path, import.meta.url), "utf8");

test("la biblioteca local muestra enlaces públicos y caducidad sin consultar datos privados", () => {
  const component = read("src/components/memorials/OfflineLibrary.tsx");
  const worker = read("public/sw.js");
  assert.ok(component.includes('type: "LIST_PROFILES"'));
  assert.ok(component.includes('href={"/m/" + profile.slug}'));
  assert.ok(component.includes("profile.expiresAt"));
  assert.ok(worker.includes("profile.name"));
  assert.ok(worker.includes("profile.expiresAt"));
  assert.ok(worker.includes("profile.photos"));
  assert.ok(!worker.includes("profile.biography"));
  assert.ok(!worker.includes("profile.access_pin"));
});

test("la biblioteca puede abrirse sin conexión con HTML generado desde el cache local", () => {
  const worker = read("public/sw.js");
  assert.ok(worker.includes('url.pathname === "/offline"'));
  assert.ok(worker.includes("return offlineLibraryResponse()"));
  assert.ok(worker.includes('href="/m/\' + slug + \'"'));
  assert.ok(worker.includes("Cache-Control"));
});
