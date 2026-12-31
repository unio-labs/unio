/** Pages name www.unio.site as their address, whichever domain they are opened on. */
import { expect, test } from "@playwright/test";
import { OLD_NAME } from "../old-name";

const SITE = "https://www.unio.site";

for (const host of ["www.unio.site", "another-host.example"]) {
  for (const path of ["/", "/router", "/integrations", "/docs"]) {
    test(`${path} on ${host} links to ${SITE}`, async ({ request, page }) => {
      const res = await request.get(path, { headers: { Host: host } });
      expect(res.status()).toBe(200);
      const html = await res.text();
      expect(html).not.toMatch(OLD_NAME);
      await page.setContent(html, { waitUntil: "commit" });
      const address = path === "/" ? SITE : SITE + path;
      await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", address);
      await expect(page.locator('meta[property="og:url"]')).toHaveAttribute("content", address);
    });
  }
}
