import { chromium } from "playwright";
import { build } from "esbuild";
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
  const quickActionsBundle = await build({
    stdin: {
      contents: `
        import React from "react";
        import { createRoot } from "react-dom/client";
        import { WorkspaceQuickActions } from "./src/components/dashboard/WorkspaceQuickActions";
        createRoot(document.getElementById("workspace-quick-actions-root")).render(<WorkspaceQuickActions />);
      `,
      resolveDir: process.cwd(), loader: "tsx"
    },
    bundle: true, write: false, jsx: "automatic", define: { "process.env.NODE_ENV": '"production"' },
    plugins: [{
      name: "next-link-test-shim",
      setup(build) {
        build.onResolve({ filter: /^next/ }, () => ({ path: "next-link-shim", namespace: "test-shim" }));
        build.onLoad({ filter: /.*/, namespace: "test-shim" }, () => ({
          contents: 'import React from "react"; export default function Link({ href, children, ...props }) { return React.createElement("a", { href, ...props }, children); }',
          loader: "js",
          resolveDir: process.cwd()
        }));
      }
    }]
  });
  for (const width of [390, 625, 1440]) {
    const page = await browser.newPage({ viewport: { width, height: 850 } });
    await page.goto("http://127.0.0.1:3000", { waitUntil: "networkidle", timeout: 120000 });
    await page.evaluate(() => { document.body.innerHTML = '<main class="inmemori-workspace min-h-screen p-4 sm:p-7 lg:p-10"><div id="workspace-quick-actions-root"></div></main>'; });
    await page.addScriptTag({ content: quickActionsBundle.outputFiles[0].text });
    const section = page.locator(".inmemori-workspace-actions");
    await section.waitFor({ state: "visible" });
    await section.getByRole("heading", { name: "¿Qué te gustaría hacer hoy?" }).waitFor();
    assert.equal(await section.getByRole("link").count(), 3);
    for (const [label, href] of [
      ["Crear una historia", "/dashboard?section=crear"],
      ["Volver a tus historias", "/dashboard?section=historias"],
      ["Seguir tus órdenes", "/dashboard?section=ordenes"]
    ]) {
      assert.equal(await section.getByRole("link", { name: new RegExp(label) }).getAttribute("href"), href);
    }
    const layout = await page.locator(".inmemori-workspace-action-grid").evaluate(el => ({
      columns: getComputedStyle(el).gridTemplateColumns.split(" ").length,
      overflow: document.documentElement.scrollWidth > window.innerWidth
    }));
    assert.equal(layout.columns, width < 640 ? 1 : width < 1024 ? 2 : 3, `Dashboard quick action columns at ${width}`);
    assert.equal(layout.overflow, false, `Dashboard quick actions must not overflow at ${width}`);
    await page.screenshot({ path: `visual-results/dashboard-quick-actions-${width}.png`, fullPage: true });
    await page.close();
  }


  const storyPathBundle = await build({
    stdin: {
      contents: `
        import React, { useState } from "react";
        import { createRoot } from "react-dom/client";
        import { PreviewCategorySelector } from "./src/components/memorials/PreviewCategorySelector";
        function App() {
          const [selection, setSelection] = useState({ category: "person", purpose: "personal_story" });
          return <div className="min-h-screen bg-[#F5F2EC] p-3 sm:p-7 lg:p-10"><div className="mx-auto max-w-5xl"><PreviewCategorySelector category={selection.category} storyPurpose={selection.purpose} disabled={false} onSelect={(category, purpose) => setSelection({ category, purpose })}/><p data-testid="story-path-selection" className="sr-only">{selection.category}:{selection.purpose}</p></div></div>;
        }
        createRoot(document.getElementById("story-path-root")).render(<App/>);
      `,
      resolveDir: process.cwd(), loader: "tsx"
    },
    bundle: true, write: false, jsx: "automatic", define: { "process.env.NODE_ENV": '"production"' }
  });
  for (const width of [390, 625, 1440]) {
    const page = await browser.newPage({ viewport: { width, height: 850 } });
    await page.goto("http://127.0.0.1:3000", { waitUntil: "networkidle", timeout: 120000 });
    await page.evaluate(() => { document.body.innerHTML = '<main id="story-path-root"></main>'; });
    await page.addScriptTag({ content: storyPathBundle.outputFiles[0].text });
    const selector = page.getByRole("group", { name: "¿Qué historia querés comenzar?" });
    await selector.waitFor();
    assert.equal(await selector.getByRole("button").count(), 3);
    assert.equal(await selector.getByRole("button", { name: /Personas/ }).getAttribute("aria-pressed"), "true");
    assert.equal(await selector.getByRole("button", { name: /Familias/ }).getAttribute("aria-pressed"), "false");
    await selector.getByRole("button", { name: /Mascotas/ }).click();
    assert.equal(await selector.getByRole("button", { name: /Mascotas/ }).getAttribute("aria-pressed"), "true");
    assert.equal(await page.getByTestId("story-path-selection").textContent(), "pet:pet_profile");
    await selector.getByRole("button", { name: /Familias/ }).click();
    assert.equal(await page.getByTestId("story-path-selection").textContent(), "person:family_album");
    assert.equal(await selector.getByRole("button", { name: /Familias/ }).getAttribute("aria-pressed"), "true");
    const layout = await selector.locator(".inmemori-story-path-grid").evaluate(el => ({
      columns: getComputedStyle(el).gridTemplateColumns.split(" ").length,
      overflow: document.documentElement.scrollWidth > window.innerWidth
    }));
    assert.equal(layout.columns, width < 640 ? 1 : width < 1024 ? 2 : 3, `Story paths grid columns at ${width}`);
    assert.equal(layout.overflow, false, `Story paths must not overflow at ${width}`);
    await page.screenshot({ path: `visual-results/story-path-selector-${width}.png`, fullPage: true });
    await page.close();
  }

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

  const reduced = await browser.newPage({ reducedMotion: "reduce" });
  await reduced.goto("http://127.0.0.1:3000", { waitUntil: "networkidle", timeout: 120000 });
  const heroAnimation = await reduced.locator(".inmemori-home-hero").evaluate(el => getComputedStyle(el, "::before").animationName);
  assert.equal(heroAnimation, "none");
  await reduced.getByRole("button", { name: "Simular escaneo QR" }).click();
  await reduced.getByText("Ejemplo de homenaje digital", { exact: true }).waitFor();
  await reduced.close();

  for (const width of [390, 625, 768, 800, 1023, 1440]) {
    const page = await browser.newPage({ viewport: { width, height: 850 } });
    await page.goto("http://127.0.0.1:3000", { waitUntil: "networkidle", timeout: 120000 });
    const login = page.getByRole("link", { name: "Ingresar", exact: true }).first();
    assert.equal(await login.isVisible(), true);
    const quickNav = page.getByRole("navigation", { name: "Navegación rápida" });
    assert.equal(await quickNav.isVisible(), width < 1024, `Quick navigation visibility at ${width}`);
    if (width < 1024) {
      await quickNav.getByRole("button", { name: "Crear", exact: true }).click();
      await page.getByRole("heading", { name: "Creá un homenaje con calma." }).waitFor();
      assert.equal(await quickNav.getByRole("button", { name: "Crear", exact: true }).getAttribute("aria-current"), "page");
      await quickNav.getByRole("button", { name: "Inicio", exact: true }).click();
      await page.getByRole("heading", { name: "Una vida merece ser contada." }).waitFor();
    }
    assert.equal(await login.getAttribute("href"), "/login");
    const categoryLabels = page.locator(".inmemori-story-card figcaption span, .inmemori-home-photo figcaption span");
    assert.equal(await categoryLabels.count(), 4, `Both hero and gallery labels for people and pets must be present at ${width}`);
    const labelStyles = await categoryLabels.evaluateAll(elements => elements.map(el => {
      const style = getComputedStyle(el);
      return { color: style.color, background: style.backgroundColor, border: style.borderTopWidth, radius: style.borderTopLeftRadius };
    }));
    for (const [index, style] of labelStyles.entries()) {
      assert.equal(style.color, "rgb(255, 249, 239)", `Gallery label ${index + 1} must use high-contrast ivory text at ${width}`);
      assert.ok(style.background.startsWith("rgba(18, 35, 29, 0.8"), `Gallery label ${index + 1} must use a dark translucent background at ${width}`);
      assert.equal(style.border, "1px", `Gallery label ${index + 1} must retain its separating border at ${width}`);
      assert.notEqual(style.radius, "0px", `Gallery label ${index + 1} must retain its pill shape at ${width}`);
    }
    const pairedPhotos = await page.locator(".inmemori-home-photo-pair").evaluate(el => {
      const people = el.querySelector(".inmemori-home-photo-person").getBoundingClientRect();
      const pets = el.querySelector(".inmemori-home-photo-pet").getBoundingClientRect();
      return { peopleHeight: people.height, petsHeight: pets.height, peopleWidth: people.width, petsWidth: pets.width };
    });
    assert.ok(Math.abs(pairedPhotos.peopleHeight - pairedPhotos.petsHeight) <= 1, `People and pet photo cards must have equal height at ${width}`);
    assert.ok(Math.abs(pairedPhotos.peopleWidth - pairedPhotos.petsWidth) <= 1, `People and pet photo cards must have equal width at ${width}`);
    const editorial = await page.locator(".inmemori-story-gallery").evaluate(el => {
      const heading = el.querySelector(".inmemori-story-heading");
      const note = el.querySelector(".inmemori-story-note");
      const signature = el.querySelector(".inmemori-story-signature");
      const paragraph = note.querySelector("p");
      return {
        headingAlign: getComputedStyle(heading).textAlign,
        signatureAlign: getComputedStyle(signature).textAlign,
        noteOverflow: paragraph.scrollHeight > paragraph.clientHeight + 1 || signature.scrollWidth > signature.clientWidth + 1
      };
    });
    assert.equal(editorial.headingAlign, "center", `Story heading must be centered at ${width}`);
    assert.equal(editorial.signatureAlign, "center", `Brand signature must be centered at ${width}`);
    assert.equal(editorial.noteOverflow, false, `Story note and signature must fit at ${width}`);
    await page.screenshot({ path: `visual-results/home-${width}.png`, fullPage: true });
    const scan = page.getByRole("button", { name: "Simular escaneo QR" });
    await scan.click();
    await page.getByText("Ejemplo de homenaje digital", { exact: true }).waitFor();
    assert.equal(await page.locator(".inmemori-demo-landscape").isVisible(), true);
    await page.getByRole("button", { name: "Volver a mostrar la placa" }).click();
    await scan.waitFor();
    for (const [label, heading] of [
      ["Crear homenaje", "Creá un homenaje con calma."],
      ["Cómo funciona", "La memoria merece un lugar para permanecer."],
      ["Planes", "Elegí cómo contar su historia."]
    ]) {
      if (width < 1280) await page.getByRole("button", { name: /^(Abrir|Cerrar) menú$/ }).click();
      const sectionButton = width < 1280
        ? page.getByRole("navigation", { name: "Menú móvil" }).getByRole("button", { name: label, exact: true })
        : page.getByRole("button", { name: label, exact: true });
      await sectionButton.click();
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
