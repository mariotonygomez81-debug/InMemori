import { chromium } from "playwright";
import assert from "node:assert/strict";

const browser = await chromium.launch();
try {
  const page = await browser.newPage({ viewport: { width: 625, height: 850 } });
  const id = "11111111-1111-4111-8111-111111111111";
  let creates = 0, photos = 0;
  await page.route("**/api/preview-drafts", async route => {
    creates++;
    if (creates === 1) { await route.abort("failed"); return; }
    await route.fulfill({ status: 201, json: { id, recovery_token: "example" } });
  });
  await page.route("**/api/preview-drafts/*/photos", async route => {
    photos++;
    await route.fulfill({ status: 201, json: { photo_id: String(photos) } });
  });
  await page.goto("http://127.0.0.1:3000", { waitUntil: "networkidle", timeout: 120000 });
  await page.getByRole("button", { name: "Crear vista previa gratis" }).click();
  await page.getByPlaceholder("Nombre de la persona o mascota").fill("Ejemplo de prueba");
  const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/aHsAAAAASUVORK5CYII=", "base64");
  await page.locator('input[type="file"]').setInputFiles([1, 2, 3].map(n => ({ name: `foto-${n}.png`, mimeType: "image/png", buffer: png })));
  await page.getByRole("button", { name: "Crear mi vista previa gratis" }).click();
  await page.waitForURL(`**/preview/${id}*`, { timeout: 30000 });
  assert.equal(creates, 2);
  assert.equal(photos, 3);
} finally { await browser.close(); }
