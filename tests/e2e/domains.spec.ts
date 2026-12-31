/** Pages name www.unio.site as their address, whichever domain they are opened on. */
import { expect, test } from "@playwright/test";

const SITE = "https://www.unio.site";

for (const host of ["www.unio.site", "triage-two-eta.vercel.app"]) {
  for (const path of ["/", "/router", "/integrations", "/docs"]) {
    test(`${path} on ${host} links to ${SITE}`, async ({ request, page }) => {
      const res = await request.get(path, { headers: { Host: host } });
      expect(res.status()).toBe(200);
      const html = await res.text();
      expect(html).not.toMatch(/triage|trg_/i);
      await page.setContent(html, { waitUntil: "commit" });
      const address = path === "/" ? SITE : SITE + path;
      await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", address);
      await expect(page.locator('meta[property="og:url"]')).toHaveAttribute("content", address);
    });
  }
}
