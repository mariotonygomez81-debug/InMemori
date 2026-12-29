import { readFileSync } from "node:fs";
import test from "node:test";
import assert from "node:assert/strict";

const source = readFileSync("src/components/dashboard/NotificationCenter.tsx", "utf8");

test("notification timestamps use semantic time elements and preserve their original machine value", () => {
  assert.match(source, /<time dateTime=\{item\.created_at\}/);
  assert.match(source, /formatDate\(item\.created_at\) \?\? "Fecha no disponible"/);
});

test("notification date formatting handles invalid timestamps without throwing", () => {
  assert.match(source, /const parsed = new Date\(value\)/);
  assert.match(source, /Number\.isNaN\(parsed\.getTime\(\)\) \? null/);
  assert.match(source, /new Intl\.DateTimeFormat\("es-AR"/);
  assert.match(source, /\}\)\.format\(parsed\)/);
});

test("confirmed notification read actions announce their result through a polite live region", () => {
  assert.match(source, /role="status" aria-live="polite" aria-atomic="true"/);
  assert.match(source, /Notificación marcada como leída\./);
  assert.match(source, /\$\{updatedCount\} notificaciones marcadas como leídas\./);
  assert.match(source, /No había notificaciones pendientes de lectura\./);
  assert.match(source, /setStatusMessage\(id/);
});

test("notification filter changes announce the applied filter after a successful first-page load", () => {
  assert.match(source, /const announceFilterChange = useRef\(false\)/);
  assert.match(source, /if \(!append && announceFilterChange\.current\)/);
  assert.match(source, /Filtro aplicado: se muestran las notificaciones sin leer\./);
  assert.match(source, /Filtro aplicado: se muestran todas las notificaciones\./);
  assert.match(source, /announceFilterChange\.current = false/);
  assert.match(source, /announceFilterChange\.current = true/);
});
