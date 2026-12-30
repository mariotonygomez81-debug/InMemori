import { chromium } from "playwright";
import { build } from "esbuild";
import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";

const bundle = await build({
  stdin: {
    contents: `
      import React from "react";
      import { createRoot } from "react-dom/client";
      import { WorkspaceMenuDrawer } from "./src/components/dashboard/WorkspaceMenuDrawer";
      createRoot(document.getElementById("test-root")).render(
        <WorkspaceMenuDrawer selectedSection="resumen">
          <nav className="inmemori-workspace-drawer-nav" aria-label="Secciones de tu espacio">
            <details open><summary>Tu espacio</summary><div><a href="#resumen" aria-current="page">Resumen</a><a href="#ordenes">Mis órdenes</a></div></details>
            <details><summary>Tus historias</summary><div><a href="#crear">Crear historia</a><a href="#historias">Mis historias</a></div></details>
            <details><summary>Cuenta</summary><div><a href="#cuenta">Mi cuenta</a><a href="#soporte">Soporte</a></div></details>
          </nav>
        </WorkspaceMenuDrawer>
      );
    `, resolveDir: process.cwd(), loader: "tsx"
  },
  bundle: true, write: false, jsx: "automatic", define: { "process.env.NODE_ENV": '"production"' }
});
const browser = await chromium.launch();
await mkdir("visual-results", { recursive: true });
try {
  for (const width of [390, 625]) {
    const page = await browser.newPage({ viewport: { width, height: 850 } });
    await page.goto("http://127.0.0.1:3000", { waitUntil: "networkidle", timeout: 120000 });
    await page.evaluate(() => { document.body.innerHTML = '<div id="test-root"></div>'; });
    await page.addScriptTag({ content: bundle.outputFiles[0].text });
    const trigger = page.getByRole("button", { name: "Abrir menú de mi espacio" });
    await trigger.click();
    const dialog = page.getByRole("dialog", { name: "Menú de mi espacio" });
    await dialog.waitFor();
    assert.equal(await trigger.getAttribute("aria-expanded"), "true");
    await dialog.getByText("Tus historias", { exact: true }).click();
    await dialog.getByRole("link", { name: "Mis historias" }).waitFor();
    await page.screenshot({ path: `visual-results/workspace-drawer-${width}.png` });
    await dialog.getByRole("link", { name: "Mis historias" }).click();
    await dialog.waitFor({ state: "hidden" });
    await page.waitForFunction(() => document.querySelector(".inmemori-workspace-menu-trigger")?.getAttribute("aria-expanded") === "false");
    await trigger.click();
    await page.keyboard.press("Escape");
    await dialog.waitFor({ state: "hidden" });
    await page.close();
  }
} finally { await browser.close(); }
