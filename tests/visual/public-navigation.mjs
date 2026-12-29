import { chromium } from "playwright";
import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";

const browser = await chromium.launch();
await mkdir("visual-results", { recursive: true });
function luminance(rgb) {
  const channels = rgb.map(v => { const x = v / 255; return x <= .04045 ? x / 12.92 : ((x + .055) / 1.055) ** 2.4; });
  return channels[0] * .2126 + channels[1] * .7152 + channels[2] * .0722;
}
function contrast(a, b) {
  const x = luminance(a), y = luminance(b);
  return (Math.max(x, y) + .05) / (Math.min(x, y) + .05);
}
try {
  for (const width of [390, 625, 1440]) {
    const page = await browser.newPage({ viewport: { width, height: 850 } });
    await page.goto("http://127.0.0.1:3000", { waitUntil: "networkidle", timeout: 120000 });
    const login = page.getByRole("link", { name: "Ingresar", exact: true }).first();
    assert.equal(await login.isVisible(), true);
    assert.equal(await login.getAttribute("href"), "/login");
    await page.screenshot({ path: `visual-results/home-${width}.png`, fullPage: true });
    for (const [label, heading] of [
      ["Crear homenaje", "Creá un homenaje con calma."],
      ["Cómo funciona", "La memoria merece un lugar para permanecer."],
      ["Planes", "Elegí cómo contar su historia."]
    ]) {
      if (width < 1280) await page.getByRole("button", { name: /^(Abrir|Cerrar) menú$/ }).click();
      await page.getByRole("button", { name: label, exact: true }).click();
      const title = page.getByRole("heading", { name: heading, exact: true });
      await title.waitFor();
      const colors = await title.evaluate(el => getComputedStyle(el).color.match(/[\d.]+/g).slice(0, 3).map(Number));
      assert.ok(contrast(colors, [232, 217, 191]) >= 4.5, `Insufficient title contrast: ${label} at ${width}`);
      await page.screenshot({ path: `visual-results/${width}-${label.replaceAll(" ", "-")}.png`, fullPage: true });
    }
    await page.close();
  }
} finally {
  await browser.close();
}
