import { chromium } from "playwright";
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";

const browser = await chromium.launch();
mkdirSync("visual-results", { recursive: true });
const viewports = [
  { width: 390, height: 844 },
  { width: 625, height: 850 },
  { width: 768, height: 900 },
  { width: 800, height: 900 },
  { width: 1023, height: 900 },
  { width: 1440, height: 1000 }
];

try {
  for (const viewport of viewports) {
    const page = await browser.newPage({ viewport });
    const id = "11111111-1111-4111-8111-111111111111";
    let creates = 0;
    let photos = 0;
    let recoveries = 0;
    let reads = 0;

    await page.route("**/api/preview-drafts", async route => {
      creates++;
      if (creates === 1) {
        await route.abort("failed");
        return;
      }
      await route.fulfill({
        status: 201,
        json: { id, recovery_token: "example-recovery-token" }
      });
    });
    await page.route(`**/api/preview-drafts/${id}/photos`, async route => {
      photos++;
      await route.fulfill({ status: 201, json: { photo_id: String(photos) } });
    });
    await page.route(`**/api/preview-drafts/${id}/recover`, async route => {
      recoveries++;
      await route.fulfill({ status: 200, json: { recovered: true } });
    });
    await page.route(`**/api/preview-drafts/${id}`, async route => {
      reads++;
      await route.fulfill({
        status: 200,
        json: {
          draft: {
            id,
            category: "person",
            story_purpose: "memorial",
            life_status: "not_specified",
            full_name: "Ejemplo de prueba",
            birth_date: null,
            death_date: null,
            epitaph: "Una historia que merece ser contada",
            biography_raw: "Una vida llena de momentos compartidos.",
            expires_at: "2027-01-03T00:00:00.000Z",
            pending_photo_count: 0,
            photos: [
              { id: "photo-1", url: null, sort_order: 0 },
              { id: "photo-2", url: null, sort_order: 1 },
              { id: "photo-3", url: null, sort_order: 2 }
            ]
          }
        }
      });
    });

    await page.goto("http://127.0.0.1:3000", {
      waitUntil: "networkidle",
      timeout: 120000
    });
    await page.getByRole("button", { name: "Crear vista previa gratis" }).click();
    await page.getByPlaceholder("Nombre de la persona o mascota").fill("Ejemplo de prueba");
    const png = Buffer.from(
      "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/aHsAAAAASUVORK5CYII=",
      "base64"
    );
    await page.locator('input[type="file"]').setInputFiles(
      [1, 2, 3].map(n => ({
        name: `foto-${n}.png`,
        mimeType: "image/png",
        buffer: png
      }))
    );
    await page.getByRole("button", { name: "Crear mi vista previa gratis" }).click();
    await page.waitForURL(`**/preview/${id}*`, { timeout: 30000 });
    await page.getByRole("heading", { name: "Ejemplo de prueba" }).waitFor();
    await page.getByText("HISTORIA PRIVADA · TEMPORAL").waitFor();

    const dimensions = await page.evaluate(() => ({
      documentWidth: document.documentElement.scrollWidth,
      viewportWidth: document.documentElement.clientWidth
    }));
    assert.ok(
      dimensions.documentWidth <= dimensions.viewportWidth + 1,
      `horizontal overflow at ${viewport.width}px: ${JSON.stringify(dimensions)}`
    );
    assert.equal(creates, 2, "creation should retry one transport failure with the same draft flow");
    assert.equal(photos, 3, "all selected photos should be uploaded");
    assert.equal(recoveries, 1, "portable recovery token should be exchanged once");
    assert.equal(reads, 1, "the created private draft should be read once");

    await page.screenshot({
      path: `visual-results/preview-${viewport.width}.png`,
      fullPage: true
    });
    await page.close();
  }
} finally {
  await browser.close();
}
