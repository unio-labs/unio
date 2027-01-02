/** "Try it now" under a new key: the request it sends and what it reads from the answer. Clicking through it is in tests/e2e/key-tester.spec.ts. */
import { readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { POST } from "@/app/api/v1/chat/completions/route";
import KeyReveal from "@/components/integrations/KeyReveal";
import { ApiClientError, testKey } from "@/lib/api-client";

const SECRET = `unio_sk_${"a1b2c3d4".repeat(4)}`;
const answer = (content: string | null, headers: Record<string, string> = {}, finish_reason = "stop") =>
  Response.json({ model: "body/model", choices: [{ message: { content }, finish_reason }] }, { headers });

function server(respond: (url: string, init: RequestInit) => Response | Promise<Response>) {
  const fetchMock = vi.fn(async (url: string, init: RequestInit) => respond(url, init));
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("the new-key box", () => {
  it("has the panel under the key, with three starter prompts", () => {
    const out = renderToStaticMarkup(createElement(KeyReveal, { secret: SECRET, name: "Bot", onDismiss: () => {} }));
    expect(out.indexOf("Try it now")).toBeGreaterThan(out.indexOf("Copy API key"));
    expect(out).toContain('placeholder="Ask anything…"');
    expect(out).toContain("Send test");
    for (const s of ["Explain what an API key is in one sentence", "Write a haiku about AI models", "Give me 3 startup name ideas"]) expect(out).toContain(s);
    expect(out).not.toContain("Now plug it into your app");
  });
});

describe("testKey", () => {
  it("sends one short request, with the key in the Authorization header and nowhere else", async () => {
    const logs = (["log", "info", "warn", "error", "debug"] as const).map((m) => vi.spyOn(console, m));
    const fetchMock = server(() => answer("Hi"));
    await testKey(SECRET, "Hello?");
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("/api/v1/chat/completions");
    expect(init.method).toBe("POST");
    expect(init.headers).toEqual({ "Content-Type": "application/json", Authorization: `Bearer ${SECRET}` });
    expect(JSON.parse(String(init.body))).toEqual({ model: "unio/auto", messages: [{ role: "user", content: "Hello?" }], max_tokens: 1000, reasoning_effort: "low" });
    for (const log of logs) expect(log).not.toHaveBeenCalled();
  });

  it("asks for little reasoning, so free reasoning models answer in time", async () => {
    const fetchMock = server(() => answer("Hi"));
    await testKey(SECRET, "Hello?");
    expect(JSON.parse(String(fetchMock.mock.calls[0][1].body))).toHaveProperty("reasoning_effort", "low");
  });

  it("reads the reply, model, time and switch from the answer", async () => {
    vi.spyOn(performance, "now").mockReturnValueOnce(1000).mockReturnValueOnce(2340);
    server(() => answer(" Hi \n", { "x-unio-model": "header/model", "x-unio-fallback": "true", "x-unio-fallback-reason": "upstream_timeout" }));
    expect(await testKey(SECRET, "Hello?")).toEqual({ reply: "Hi", model: "header/model", switched: true, switchReason: "upstream_timeout", seconds: 1.34 });
  });

  it("falls back to the model in the body", async () => {
    server(() => answer("Hi", { "x-unio-fallback": "false" }));
    expect(await testKey(SECRET, "Hello?")).toMatchObject({ reply: "Hi", model: "body/model", switched: false, switchReason: null });
  });

  it.each([null, "", " \n "])("explains an answer without text (%j)", async (content) => {
    server(() => answer(content, {}, "length"));
    await expect(testKey(SECRET, "Hello?")).rejects.toThrow("The model ran out of room before answering. Try a shorter question.");
    server(() => answer(content));
    await expect(testKey(SECRET, "Hello?")).rejects.toThrow("The model sent back an empty answer. Try again.");
  });

  it("passes on the real endpoint's own error message", async () => {
    server((url, init) => POST(new Request(`http://localhost${url}`, init)));
    const err = await testKey(SECRET, "Hello?").catch((e: unknown) => e);
    expect(err).toBeInstanceOf(ApiClientError);
    expect(err).toMatchObject({ status: 401, message: "That isn't a valid Unio API key. Create one on the Router page." });
  });

  it("never shows a crash page or half an answer", async () => {
    server(() => new Response("Error: boom\n    at handler (route.js:1:1)", { status: 500 }));
    await expect(testKey(SECRET, "Hello?")).rejects.toThrow("The server answered with an error (500).");
    server(() => new Response('{"choices": [', { status: 200 }));
    await expect(testKey(SECRET, "Hello?")).rejects.toThrow("The answer didn’t arrive in full. Try again.");
  });
});

it("the components holding the key never mention storage, addresses or logs", () => {
  for (const f of ["KeyTester", "KeyReveal"]) {
    expect(readFileSync(`src/components/integrations/${f}.tsx`, "utf8"), f).not.toMatch(/localStorage|sessionStorage|indexedDB|document\.cookie|console\.|fetch\(|sendBeacon|replaceState|pushState/);
  }
});
