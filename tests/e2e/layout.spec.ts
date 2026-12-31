/** Every page fits its window, and the phone menu works. */
import { expect, test } from "@playwright/test";

const PAGES = ["/", "/router", "/integrations", "/docs"];

for (const width of [320, 360, 768, 1280]) {
  test(`nothing is cut off at the sides at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    for (const path of PAGES) {
      await page.goto(path);
      await page.waitForLoadState("networkidle");
      const outside = await page.evaluate(() => {
        const clipped = (el: Element) => {
          for (let p = el.parentElement; p; p = p.parentElement) if (p.id !== "page-scroll" && getComputedStyle(p).overflowX !== "visible" && !p.matches("main, body, html")) return true;
          return false;
        };
        return [...document.querySelectorAll("#page-scroll *")]
          .filter((el) => !el.closest("[aria-hidden=true], .sr-only") && !clipped(el))
          .filter((el) => {
            const r = el.getBoundingClientRect();
            return r.width > 0 && (r.left < -0.5 || r.right > window.innerWidth + 0.5);
          })
          .map((el) => `${el.tagName}.${el.getAttribute("class")}`);
      });
      expect(outside, path).toEqual([]);
    }
  });
}

test("the phone menu opens, closes with Escape, and links to the pages", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await page.goto("/");
  const nav = page.getByRole("navigation", { name: "Primary" });
  await expect(nav).toBeHidden();

  await page.getByRole("button", { name: "Open menu" }).click();
  await expect(nav).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(nav).toBeHidden();
  await expect(page.getByRole("button", { name: "Open menu" })).toBeFocused();

  // The Coming Soon dialog closes on its own, leaving the menu
  await page.getByRole("button", { name: "Open menu" }).click();
  await nav.getByRole("button", { name: "Coming Soon" }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(nav).toBeVisible();

  await nav.getByRole("link", { name: "Pricing" }).click();
  await expect(page).toHaveURL(/\/docs#payments$/);
  await expect(page.getByRole("heading", { name: "Payments & Fees" })).toBeInViewport();
});

test("Get your key opens the key builder", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("link", { name: "Get your key" }).click();
  await expect(page).toHaveURL(/\/router$/);
  await expect(page.getByRole("button", { name: /Create Free Unified Key/ })).toBeVisible();
});

test("with reduced motion the key and all ten cards are shown at rest", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await expect(page.locator("[data-world].is-ready")).toHaveCount(1);
  const state = () => page.locator("[data-card]").evaluateAll((cards) => cards.map((c) => [(c as HTMLElement).style.transform, (c as HTMLElement).style.opacity]));
  const first = await state();
  expect(first.map(([, opacity]) => opacity)).toEqual(Array(10).fill("1"));
  await page.waitForTimeout(300);
  expect(await state()).toEqual(first);
});

test("the signed-in wallet menu fits a phone", async ({ page }) => {
  await page.route("**/api/v1/auth/session", (route) => route.fulfill({ json: { authenticated: true, address: "0x52908400098527886e0f7030069857d2e4169ee7" } }));
  await page.setViewportSize({ width: 320, height: 740 });
  for (const path of ["/", "/router"]) {
    await page.goto(path);
    await page.getByRole("button", { name: /^Wallet 0x/ }).click();
    const box = (await page.locator(".wl-menu__panel").boundingBox())!;
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(320);
  }
});
