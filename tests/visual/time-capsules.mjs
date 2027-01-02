import { chromium } from "playwright";
import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";

const browser = await chromium.launch();
await mkdir("visual-results", { recursive: true });
try {
  for (const width of [390, 625, 768, 1023, 1440]) {
    const page = await browser.newPage({ viewport: { width, height: 900 } });
    await page.goto("http://127.0.0.1:3000", { waitUntil: "networkidle", timeout: 120000 });

    const promo = page.getByRole("heading", {
      name: "Hay palabras que merecen esperar el momento indicado."
    });
    await promo.waitFor({ state: "visible" });
    assert.equal(await promo.isVisible(), true, `Home capsule promotion at ${width}`);
    await page.screenshot({
      path: `visual-results/time-capsules-home-${width}.png`,
      fullPage: true
    });

    if (width < 1280) {
      await page.getByRole("button", { name: "Abrir menú" }).click();
      await page.getByRole("navigation", { name: "Menú móvil" })
        .getByRole("button", { name: "Cápsulas del tiempo", exact: true }).click();
    } else {
      await page.getByRole("navigation", { name: "Navegación principal" })
        .getByRole("button", { name: "Cápsulas del tiempo", exact: true }).click();
    }

    const heading = page.getByRole("heading", {
      name: "Un mensaje de hoy. Un recuerdo para el momento indicado."
    });
    await heading.waitFor({ state: "visible" });
    if (width < 1024) {
      const quickNav = page.getByRole("navigation", { name: "Navegación rápida" });
      assert.equal(
        await quickNav.getByRole("button", { name: "Cápsulas", exact: true }).getAttribute("aria-current"),
        "page",
        `Quick navigation announces Cápsulas as the current page at ${width}`
      );
      await page.waitForFunction(() => {
        const current = document.querySelector('.inmemori-public-bottom-nav button[aria-current="page"]');
        return Boolean(current && getComputedStyle(current).backgroundColor === "rgb(32, 59, 50)");
      }, { timeout: 5000 });
      assert.equal(
        await quickNav.getByRole("button", { name: "Inicio", exact: true }).getAttribute("aria-current"),
        null,
        `Inicio is not announced as current on the Cápsulas page at ${width}`
      );
    } else {
      assert.equal(
        await page.getByRole("navigation", { name: "Navegación principal" })
          .getByRole("button", { name: "Cápsulas del tiempo", exact: true }).getAttribute("aria-current"),
        "page",
        `Desktop navigation announces Cápsulas del tiempo as the current page at ${width}`
      );
    }
    await page.getByText("Servicio incluido en Legado", { exact: true }).waitFor();
    await page.getByRole("heading", { name: "Escribí lo que querés conservar" }).waitFor();
    await page.getByRole("heading", { name: "Elegí la fecha de apertura" }).waitFor();
    await page.getByRole("heading", { name: "Mantenelo bajo tu control" }).waitFor();

    const checkout = page.getByRole("link", { name: "Elegir Legado" });
    assert.equal(await checkout.getAttribute("href"), "/checkout/legado");
    assert.equal(await page.getByText(/hasta 10 cápsulas por homenaje/i).count(), 1);
    assert.equal(await page.getByText(/hasta 5\.000 caracteres/i).count(), 1);
    assert.equal(await page.getByText(/no se ofrecen adjuntos ni canales de entrega externos/i).count(), 1);

    const layout = await page.evaluate(() => ({
      overflow: document.documentElement.scrollWidth > window.innerWidth,
      headingVisible: (() => {
        const rect = document.querySelector("h2")?.getBoundingClientRect();
        return Boolean(rect && rect.width > 0 && rect.height > 0);
      })()
    }));
    assert.equal(layout.overflow, false, `Capsule page must not overflow at ${width}`);
    assert.equal(layout.headingVisible, true);

    if (width <= 1023) {
      const navLayout = await page.evaluate(() => {
        const nav = document.querySelector(".inmemori-public-bottom-nav");
        if (!nav) return null;
        const style = getComputedStyle(nav);
        return {
          columns: style.gridTemplateColumns.split(" ").length,
          height: nav.getBoundingClientRect().height
        };
      });
      assert.ok(navLayout, `Mobile quick navigation exists at ${width}`);
      assert.equal(navLayout.columns, 4, `All four quick links stay on one row at ${width}`);
      assert.ok(navLayout.height <= 100, `Quick navigation does not become a tall overlay at ${width}`);

      await page.screenshot({
        path: `visual-results/time-capsules-viewport-${width}.png`
      });
      await page.evaluate(() => window.scrollTo({ top: document.documentElement.scrollHeight, behavior: "instant" }));
      const footerVisibility = await page.evaluate(() => {
        const footer = document.querySelector("footer")?.getBoundingClientRect();
        const nav = document.querySelector(".inmemori-public-bottom-nav")?.getBoundingClientRect();
        return Boolean(footer && nav && footer.bottom <= nav.top + 1);
      });
      assert.equal(footerVisibility, true, `Footer remains above the fixed navigation at ${width}`);
    }

    await page.screenshot({
      path: `visual-results/time-capsules-${width}.png`,
      fullPage: true
    });
    await page.close();
  }
} finally {
  await browser.close();
}
