import { chromium } from "playwright";
import assert from "node:assert/strict";
import { mkdir, readFile } from "node:fs/promises";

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
  // Exercise the workspace skip link with the same markup used by the dashboard.
  const dashboard = await readFile("src/app/dashboard/page.tsx", "utf8");
  assert.match(dashboard, /id="contenido-principal" tabIndex=\{-1\}/);
  const match = dashboard.match(/<a href="#contenido-principal" className="inmemori-skip-link">([^<]+)<\/a>/);
  assert.ok(match, "Workspace skip link must target the content");
  const keyboardPage = await browser.newPage({ viewport: { width: 625, height: 850 } });
  await keyboardPage.goto("http://127.0.0.1:3000", { waitUntil: "networkidle", timeout: 120000 });
  await keyboardPage.evaluate(label => {
    const link = document.createElement("a");
    link.href = "#contenido-principal";
    link.className = "inmemori-skip-link";
    link.textContent = label;
    document.body.prepend(link);
  }, match[1]);
  const skip = keyboardPage.locator(".inmemori-skip-link");
  assert.ok((await skip.boundingBox()).width <= 1, "Skip link must be visually hidden initially");
  await keyboardPage.keyboard.press("Tab");
  assert.equal(await skip.evaluate(el => el.matches(":focus-visible")), true);
  const focusedBox = await skip.boundingBox();
  const headerBox = await keyboardPage.locator("header").first().boundingBox();
  assert.ok(focusedBox.width > 100 && focusedBox.y > headerBox.y + headerBox.height, "Focused link must not cover the header");
  await keyboardPage.close();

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
