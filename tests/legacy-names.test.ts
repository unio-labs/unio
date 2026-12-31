/** Names from before the rename to Unio: still accepted, never shown. */
import { readdirSync, readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { OPTIONS, POST as complete } from "@/app/api/v1/chat/completions/route";
import { GET as models } from "@/app/api/v1/models/route";
import { WALLET_REQUIRED_EVENT } from "@/lib/api-client";
import { codingTools } from "@/lib/coding-tools";
import { API_KEY_RE, KEY_PREFIX, QUICKSTART_LANGS, ROUTER_MODEL, STRICT_CURL_FLAG, quickstartSnippet } from "@/lib/integrations";
import { PLATFORMS } from "@/lib/platforms";
import { isAutoModel } from "@/server/gateway";
import { isApiKey, shownPrefix } from "@/server/legacy-names";
import { resetCatalogue } from "@/server/models";
import { chat, get, json, mintKey, mockProviders, post, wallet, type SentRequest } from "./helpers";

const OLD_NAME = /triage|trg_/i;
const HEX = "0123456789abcdef".repeat(2);

beforeEach(() => {
  resetCatalogue();
  vi.stubEnv("SUPABASE_URL", "");
  vi.stubEnv("OPENROUTER_API_KEY", "server-key");
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

const answering = () => mockProviders((r) => chat("Six.", r.body.model)).sent;

async function run(secret: string, body: object = {}, headers: Record<string, string> = {}) {
  const res = await complete(post({ messages: [{ role: "user", content: "What are the decimals of USDC?" }], ...body }, { Authorization: `Bearer ${secret}`, ...headers }));
  const text = await res.text();
  return { status: res.status, headers: [...res.headers], text, body: JSON.parse(text) };
}
/** An answer without the parts that differ each time. */
const steady = ({ status, headers, body }: Awaited<ReturnType<typeof run>>) => ({
  status,
  headers: headers.filter(([k]) => !k.startsWith("x-ratelimit")),
  body: { ...body, id: 0, created: 0 },
});
const sentModels = (sent: SentRequest[]) => sent.map((s) => s.body.model);

describe("API keys", () => {
  it("start with unio_sk_, and old ones still count as whole keys", () => {
    expect(KEY_PREFIX).toBe("unio_sk_");
    expect(API_KEY_RE.test(`unio_sk_${HEX}`)).toBe(true);
    for (const key of [`unio_sk_${HEX}`, `trg_sk_${HEX}`]) expect(isApiKey(key)).toBe(true);
    for (const key of [`trg_sk_${HEX}0`, `trg_sk_${HEX.slice(1)}`, `xtrg_sk_${HEX}`, `sk_${HEX}`]) expect(isApiKey(key)).toBe(false);
  });

  it("of both kinds run requests, and an unknown old one gets the usual error", async () => {
    answering();
    for (const brand of ["unio_sk_", "trg_sk_"]) {
      const { secret } = await mintKey(wallet("legacy"), { brand });
      expect(secret.startsWith(brand)).toBe(true);
      expect((await run(secret)).status).toBe(200);
    }
    const unknown = await run(`trg_sk_${HEX}`);
    expect(unknown.status).toBe(401);
    expect(unknown.body).toEqual((await run(`unio_sk_${HEX}`)).body);
  });

  it("are shown without the old brand", () => {
    expect(shownPrefix("trg_sk_a1b2...")).toBe("sk_a1b2...");
    expect(shownPrefix("unio_sk_a1b2...")).toBe("unio_sk_a1b2...");
  });
});

describe("chat completions", () => {
  it("treats triage/auto exactly like unio/auto", async () => {
    expect(ROUTER_MODEL).toBe("unio/auto");
    expect([isAutoModel("unio/auto"), isAutoModel("triage/auto"), isAutoModel("triage/other")]).toEqual([true, true, false]);
    const sent = answering();
    const { secret } = await mintKey(wallet("legacy"));
    const now = await run(secret, { model: "unio/auto" });
    const old = await run(secret, { model: "triage/auto" });
    expect(now.status).toBe(200);
    expect(now.body.unio.requested_model).toBe("unio/auto");
    expect(steady(old)).toEqual(steady(now));
    expect(sentModels(sent)[1]).toBe(sentModels(sent)[0]);
  });

  it("follows the old policy header, and the new one if both are sent", async () => {
    const sent = answering();
    const { secret } = await mintKey(wallet("legacy"));
    await run(secret, {}, { "X-Unio-Policy": "lowest-cost" });
    await run(secret, {}, { "X-Triage-Policy": "lowest-cost" });
    await run(secret, {}, { "X-Unio-Policy": "max-security" });
    await run(secret, {}, { "X-Unio-Policy": "max-security", "X-Triage-Policy": "lowest-cost" });
    const [cheap, oldCheap, secure, both] = sentModels(sent);
    expect(cheap).not.toBe(secure);
    expect([oldCheap, both]).toEqual([cheap, secure]);
  });

  it("follows the old fallback header, and the new one if both are sent", async () => {
    const { secret } = await mintKey(wallet("legacy"), { spendCapUsd: 0 });
    const tries = async (headers: Record<string, string>) => {
      const { sent } = mockProviders(() => json({}, 429));
      await run(secret, {}, headers);
      return sent.length;
    };
    expect(await tries({ "X-Unio-Fallback": "false" })).toBe(1);
    expect(await tries({ "X-Triage-Fallback": "false" })).toBe(1);
    expect(await tries({ "X-Unio-Fallback": "true", "X-Triage-Fallback": "false" })).toBeGreaterThan(1);
  });

  it("never answers with an old name", async () => {
    answering();
    const { secret } = await mintKey(wallet("legacy"), { brand: "trg_sk_" });
    const all = [
      await run(secret, { model: "triage/auto" }),
      await run(secret, {}, { "X-Triage-Policy": "nope" }),
      await run(secret, {}, { "X-Triage-Fallback": "nope" }),
      await run(secret, { model: "not a model" }),
      await run("trg_sk_nope"),
    ];
    expect(all.map((r) => r.status)).toEqual([200, 400, 400, 400, 401]);
    for (const r of all) expect(JSON.stringify([r.headers, r.text])).not.toMatch(OLD_NAME);

    const exposed = Object.fromEntries(all[0].headers)["access-control-expose-headers"].split(", ");
    for (const h of ["model", "fallback", "fallback-reason", "requested-model", "routed-model", "tier", "savings-percent"]) expect(exposed).toContain(`x-unio-${h}`);
    expect(JSON.stringify([...OPTIONS(get()).headers])).not.toMatch(OLD_NAME);
  });

  it("lets browser apps that still send the old headers through", () => {
    const asked = "authorization,x-triage-policy,x-triage-fallback";
    expect(OPTIONS(get("", { "Access-Control-Request-Headers": asked })).headers.get("access-control-allow-headers")).toBe(asked);
  });
});

describe("everything else on show", () => {
  it("has no old name in the model list, the samples or the guides", async () => {
    answering();
    const list = await (await models(get())).text();
    expect(list).toContain('"unio_tier"');
    const samples = QUICKSTART_LANGS.map((l) => quickstartSnippet(l.id, "balanced"));
    for (const s of samples) expect(s).toMatch(/X-Unio-Policy[^]*unio\/auto/);
    expect(JSON.stringify([list, samples, PLATFORMS, codingTools("KEY", "auto"), STRICT_CURL_FLAG, WALLET_REQUIRED_EVENT])).not.toMatch(OLD_NAME);
  });

  it("only leaves old names in the source where they are internal or an alias", () => {
    /** Each file with one, and what it may hold. Type imports and comments aren't counted. */
    const ALLOWED: Record<string, RegExp> = {
      "server/legacy-names.ts": /trg_|triage\/auto|x-triage-/g,
      "server/auth.ts": /triage_session|triage_browser|triage:\$\{use\}/g,
      "server/counters.ts": /triage:\$\{key\}/g,
      "server/db/index.ts": /__triageDb/g,
      "server/db/supabase.ts": /triage_(api_keys|usage_logs|payments)/g,
      "server/ranker.ts": /TriageTier/g,
      "types/triage.ts": /TriageTier/g,
      "lib/router-sim.ts": /TRIAGE_DISCOUNT_PCT/g,
      "lib/x402.ts": /TRIAGE_(DISCOUNT_PCT|REFERENCE_PRICE_USD)/g,
      "lib/usdc-checkout.ts": /triage:payments:/g,
      "app/api/v1/router/simulate/route.ts": /payWithTriage/g,
      "app/api/v1/x402/test-quote/route.ts": /"triage"/g,
    };
    for (const f of readdirSync("src", { recursive: true, encoding: "utf8" }).filter((f) => /\.(tsx?|css)$/.test(f))) {
      const code = readFileSync(`src/${f}`, "utf8")
        .replace(/\/\*[^]*?\*\//g, "")
        .replace(/^\s*\/\/.*$/gm, "")
        .replaceAll('"@/types/triage"', "")
        .replace(ALLOWED[f] ?? /$^/, "");
      expect(code, f).not.toMatch(OLD_NAME);
    }
  });
});
