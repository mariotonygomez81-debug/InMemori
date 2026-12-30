import { chromium } from "playwright";
import { build } from "esbuild";
import assert from "node:assert/strict";
import { mkdir, readFile } from "node:fs/promises";

const dashboard = await readFile("src/app/dashboard/page.tsx", "utf8");
const start = dashboard.indexOf('<nav aria-label="Accesos rápidos"');
const end = dashboard.indexOf("</nav>", start) + "</nav>".length;
assert.ok(start >= 0 && end > start, "Bottom navigation must be present");
const nav = dashboard.slice(start, end);
const bundle = await build({
  stdin: {
    contents: `
      import React from "react";
      import { createRoot } from "react-dom/client";
      import { LayoutDashboard, FileText, ShoppingBag, Heart, Bell, Headset, UserRound } from "lucide-react";
      const Link = ({ href, ...props }) => <a href={href} {...props}/>;
      function Navigation() { const selectedSection = "resumen"; return ( ${nav} ); }
      createRoot(document.getElementById("test-root")).render(<Navigation/>);
    `, resolveDir: process.cwd(), loader: "tsx"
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
    const bottomNav = page.getByRole("navigation", { name: "Accesos rápidos" });
    await bottomNav.waitFor({ state: width < 1024 ? "visible" : "hidden" });
    if (width < 1024) {
      assert.equal(await bottomNav.getByRole("link").count(), 7);
      assert.equal(await bottomNav.getByRole("link", { name: "Inicio" }).getAttribute("aria-current"), "page");
      assert.equal(await bottomNav.evaluate(el => getComputedStyle(el).position), "fixed");
      await page.screenshot({ path: `visual-results/workspace-bottom-${width}.png` });
      const account = bottomNav.getByRole("link", { name: "Cuenta" });
      await account.scrollIntoViewIfNeeded();
      assert.equal(await account.getAttribute("href"), "/dashboard?section=cuenta");
    }
    await page.close();
  }
} finally { await browser.close(); }
