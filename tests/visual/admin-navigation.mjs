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
const supportBundle = await build({
  stdin: { contents: `
    import React from "react";
    import { createRoot } from "react-dom/client";
    import { SupportInbox } from "./src/components/admin/SupportInbox";
    createRoot(document.getElementById("support-root")).render(<SupportInbox/>);
  `, resolveDir: process.cwd(), loader: "tsx" },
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

  for (const width of [390, 625, 1440]) {
    const page = await browser.newPage({ viewport: { width, height: 850 } });
    await page.route("**/api/admin/support/tickets?**", route => route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ tickets: [{ id: "ticket-1", user_id: "user-1", subject: "Ayuda con mi historia", category: "stories", status: "open", last_activity_at: "2026-12-31T12:00:00Z", profiles: { full_name: "Ana", email: "ana@example.test" } }], hasMore: false, nextOffset: 1 }) }));
    await page.route("**/api/admin/support/tickets/ticket-1?**", route => route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ messages: [{ id: "message-1", sender_role: "user", body: "Necesito ayuda para continuar.", created_at: "2026-12-31T12:00:00Z" }], hasMore: false, nextOffset: 1 }) }));
    await page.goto("http://127.0.0.1:3000", { waitUntil: "networkidle", timeout: 120000 });
    await page.evaluate(() => { document.body.innerHTML = '<main class="inmemori-support-harness min-h-screen w-full bg-[#F5F2EC] p-3 sm:p-6"><div id="support-root"></div></main>'; });
    await page.addScriptTag({ content: supportBundle.outputFiles[0].text });
    const list = page.locator(".inmemori-support-ticket-list");
    const detail = page.locator(".inmemori-support-ticket-detail");
    await list.getByRole("button", { name: /Ayuda con mi historia/ }).waitFor();
    if (width < 1024) {
      assert.equal(await list.isVisible(), true);
      assert.equal(await detail.isVisible(), false);
      await list.getByRole("button", { name: /Ayuda con mi historia/ }).click();
      assert.equal(await list.isVisible(), false);
      assert.equal(await detail.isVisible(), true);
      await detail.getByRole("button", { name: "Volver a solicitudes" }).click();
      assert.equal(await list.isVisible(), true);
      assert.equal(await detail.isVisible(), false);
      await list.getByRole("button", { name: /Ayuda con mi historia/ }).click();
    } else {
      assert.equal(await list.isVisible(), true);
      assert.equal(await detail.isVisible(), true);
    }
    const bounds = await detail.boundingBox();
    assert.ok(bounds && bounds.width > width * .5, `Support detail should use the available width at ${width}`);
    await page.screenshot({ path: `visual-results/admin-support-master-detail-${width}.png`, fullPage: true });
    await page.close();
  }
} finally { await browser.close(); }
