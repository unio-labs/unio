/** "Try it now" in the new-key box, in a real browser. Only the gateway's answer is made up. */
import { expect, test, type Page, type Route } from "@playwright/test";

// Counted on its own, so these tests don't use up the other files' requests per minute
test.use({ extraHTTPHeaders: { "x-real-ip": "10.0.0.2" } });

const CHAT = "**/api/v1/chat/completions";
const panel = (page: Page) => page.locator(".ig-reveal .ig-try");
const sendButton = (page: Page) => panel(page).locator("button[type=submit]");

/** Makes a free key and returns its secret. */
async function makeKey(page: Page) {
  await page.goto("/router");
  await expect(panel(page)).toHaveCount(0);
  await page.locator(".ig-free__btn").click();
  await expect(panel(page)).toBeVisible();
  return (await page.locator(".ig-reveal__key code").textContent())!;
}
const fitsPhone = async (page: Page) => expect(await page.evaluate(() => [...document.querySelectorAll(".ig-try, .ig-try *")].every((el) => el.getBoundingClientRect().right <= window.innerWidth))).toBe(true);

test("sends the prompt with the new key, once, then shows the reply, model and time", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 740 });
  const sent: Route[] = [];
  const urls: string[] = [];
  const logs: string[] = [];
  page.on("request", (r) => urls.push(r.url()));
  page.on("console", (m) => logs.push(m.text()));
  let release = () => {};
  const held = new Promise<void>((r) => (release = r));
  await page.route(CHAT, async (route) => {
    sent.push(route);
    await held;
    await route.fulfill({
      json: { model: "body/model", choices: [{ message: { role: "assistant", content: "Silent weights awake" } }] },
      headers: { "x-unio-model": "lab-c/gift:free", "x-unio-fallback": "true", "x-unio-fallback-reason": "upstream_timeout" },
    });
  });

  const secret = await makeKey(page);
  await expect(sendButton(page)).toBeDisabled();
  await panel(page).getByRole("button", { name: "Write a haiku about AI models" }).click();
  const box = panel(page).getByPlaceholder("Ask anything…");
  await expect(box).toHaveValue("Write a haiku about AI models");
  await sendButton(page).click();

  await expect(sendButton(page)).toHaveText("Routing…");
  await expect(sendButton(page)).toBeDisabled();
  await box.press("Enter");
  await page.waitForTimeout(300);
  release();

  await expect(panel(page).locator(".ig-try__reply")).toHaveText("Silent weights awake");
  await expect(panel(page)).toContainText(/Answered by lab-c\/gift:free in \d+\.\ds/);
  await expect(panel(page)).toContainText("Switched models automatically (upstream_timeout)");
  await expect(sendButton(page)).toHaveText("Send test");
  await fitsPhone(page);

  expect(sent).toHaveLength(1);
  const req = sent[0].request();
  expect(req.method()).toBe("POST");
  expect(req.headers().authorization).toBe(`Bearer ${secret}`);
  expect(req.postDataJSON()).toEqual({ model: "unio/auto", messages: [{ role: "user", content: "Write a haiku about AI models" }], max_tokens: 1000, reasoning_effort: "low" });
  expect(urls.join("\n") + logs.join("\n")).not.toContain(secret);

  await panel(page).getByRole("link", { name: "Now plug it into your app →" }).click();
  await expect(page).toHaveURL(/\/integrations$/);
});

test("says so in plain words when the limit is reached, and can be sent again", async ({ page }) => {
  let calls = 0;
  await page.route(CHAT, (route) => {
    calls++;
    return calls === 1
      ? route.fulfill({ status: 429, json: { error: { code: "daily_cap_reached", message: "Today's shared credit is used up." } } })
      : route.fulfill({ json: { model: "body/model", choices: [{ message: { content: "Hello" } }] } });
  });
  await makeKey(page);
  await panel(page).getByPlaceholder("Ask anything…").fill("Hi");
  await sendButton(page).click();
  await expect(panel(page).locator(".ig-error")).toHaveText("You’ve hit today’s free limit. Try again later.");
  await expect(panel(page).getByRole("link")).toHaveCount(0);

  await sendButton(page).click();
  await expect(panel(page)).toContainText("Answered by body/model");
  await expect(panel(page).locator(".ig-error")).toHaveCount(0);
  await expect(panel(page)).not.toContainText("Switched models");

  // A second key starts with a clean panel
  await page.locator(".ig-free__btn").click();
  await expect(page.locator(".ig-keys tbody tr")).toHaveCount(2);
  await expect(panel(page).locator(".ig-try__reply")).toHaveCount(0);
});

test("a slow model changes the button's words, and an empty reply is explained instead of shown", async ({ page }) => {
  let release = () => {};
  await page.route(CHAT, async (route) => {
    await new Promise<void>((r) => (release = r));
    await route.fulfill({ json: { model: "body/model", choices: [{ message: { content: "" }, finish_reason: "length" }] } });
  });
  await page.clock.install();
  await makeKey(page);
  await panel(page).getByPlaceholder("Ask anything…").fill("Hi");
  await sendButton(page).click();
  await expect(sendButton(page)).toHaveText("Routing…");
  await page.clock.runFor(4000);
  await expect(sendButton(page)).toHaveText("Routing…");
  await page.clock.runFor(1500);
  await expect(sendButton(page)).toHaveText("Still thinking…");
  await expect(sendButton(page)).toBeDisabled();
  release();
  await expect(panel(page).locator(".ig-error")).toHaveText("The model ran out of room before answering. Try a shorter question.");
  await expect(panel(page).locator(".ig-try__reply")).toHaveCount(0);

  // The next wait starts from the first words again
  await sendButton(page).click();
  await expect(sendButton(page)).toHaveText("Routing…");
  release();
});

test("shows the real gateway's own message for any other error", async ({ page }) => {
  // The test server has no upstream key, so the real route refuses after accepting the new key
  await makeKey(page);
  await panel(page).getByPlaceholder("Ask anything…").fill("Hi");
  await sendButton(page).click();
  await expect(panel(page).locator(".ig-error")).toContainText("Live AI isn't switched on for this server.");
});

test("the loading mark holds still with reduced motion", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.route(CHAT, () => {});
  await makeKey(page);
  await panel(page).getByPlaceholder("Ask anything…").fill("Hi");
  await sendButton(page).click();
  await expect(panel(page).locator(".ig-try__spinner")).toHaveCSS("animation-name", "none");
});
