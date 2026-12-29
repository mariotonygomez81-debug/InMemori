import { chromium } from "playwright";
import { build } from "esbuild";
import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";

const bundle = await build({
  stdin: {
    contents: `
      import React, { useState } from "react";
      import { createRoot } from "react-dom/client";
      import { AdminNavigation } from "./src/components/admin/AdminNavigation";
      const groups = [
        { label: "General", items: [["overview","Resumen"],["orders","Órdenes"],["memorials","Homenajes"]] },
        { label: "Atención y comunidad", items: [["moderation","Denuncias"],["support","Soporte"]] },
        { label: "Operaciones", items: [["commissions","Comisiones B2B"],["videos","Videos YouTube"],["tools","Herramientas"]] }
      ];
      function App() {
        const [active, setActive] = useState("overview");
        return <div className="inmemori-admin-console"><AdminNavigation groups={groups} active={active} onSelect={setActive}/><div data-testid="selected">{active}</div></div>;
      }
      createRoot(document.getElementById("test-root")).render(<App/>);
    `,
    resolveDir: process.cwd(), loader: "tsx"
  },
  bundle: true, write: false, jsx: "automatic", define: { "process.env.NODE_ENV": '"production"' }
});
const browser = await chromium.launch();
await mkdir("visual-results", { recursive: true });
try {
  for (const width of [390, 625, 1440]) {
    const page = await browser.newPage({ viewport: { width, height: 850 } });
    await page.goto("http://127.0.0.1:3000", { waitUntil: "networkidle", timeout: 120000 });
    await page.evaluate(() => { document.body.innerHTML = '<div id="test-root"></div>'; });
    await page.addScriptTag({ content: bundle.outputFiles[0].text });
    if (width < 1024) {
      const trigger = page.getByRole("button", { name: "Menú de administración" });
      await trigger.click();
      const drawer = page.getByRole("dialog", { name: "Menú de administración" });
      await drawer.waitFor();
      await drawer.getByRole("button", { name: "Operaciones" }).click();
      await drawer.getByRole("button", { name: "Videos YouTube" }).waitFor();
      await page.screenshot({ path: `visual-results/admin-drawer-${width}.png` });
      await drawer.getByRole("button", { name: "Videos YouTube" }).click();
      await drawer.waitFor({ state: "hidden" });
      assert.equal(await page.getByTestId("selected").textContent(), "videos");
      await trigger.click();
      await page.keyboard.press("Escape");
      await drawer.waitFor({ state: "hidden" });
    } else {
      const sidebar = page.locator(".inmemori-admin-sidebar");
      await sidebar.getByRole("button", { name: "Operaciones" }).click();
      await sidebar.getByRole("button", { name: "Videos YouTube" }).click();
      assert.equal(await page.getByTestId("selected").textContent(), "videos");
      assert.equal(await sidebar.getByRole("button", { name: "Videos YouTube" }).getAttribute("aria-current"), "page");
      await page.screenshot({ path: `visual-results/admin-sidebar-${width}.png` });
    }
    await page.close();
  }
} finally { await browser.close(); }
