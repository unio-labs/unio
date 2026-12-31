/** Free keys made without a wallet: they belong to the browser that made them. */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DELETE as revokeKey, GET as getKey, PATCH as patchKey } from "@/app/api/v1/keys/[id]/route";
import { ANONYMOUS_KEY_LIMIT, GET as listKeys, POST as createKey } from "@/app/api/v1/keys/route";
import { createKeySchema, defaultKeyName, type ApiKeyRecord } from "@/lib/integrations";
import { JOB_IDS } from "@/lib/smart-router";
import { BROWSER_COOKIE, OLD_BROWSER_COOKIE, SESSION_COOKIE } from "@/server/auth";
import { resetCounters } from "@/server/counters";
import { resetCatalogue } from "@/server/models";
import { get, mockProviders, post, signedIn, wallet } from "./helpers";

type Headers = Record<string, string>;
const FREE = { filters: ["free"] };
const PAID = { routingMode: "preselected", selectedModels: ["openai/model-0"] };
const ctx = (id: string) => ({ params: Promise.resolve({ id }) });
const make = (body: object = FREE, headers: Headers = {}) => createKey(post(body, headers));
const cookieOf = (res: Response) => ({ Cookie: res.headers.get("set-cookie")!.split(";")[0] });
const keysOf = async (headers: Headers): Promise<ApiKeyRecord[]> => (await (await listKeys(get("", headers))).json()).keys;
const code = async (res: Response) => [res.status, (await res.json()).error?.code];

beforeEach(() => {
  resetCounters();
  resetCatalogue();
  for (const name of ["SUPABASE_URL", "SUPABASE_SERVICE_ROLE_KEY", "AUTH_SESSION_SECRET", "KV_REST_API_URL", "UPSTASH_REDIS_REST_URL"]) vi.stubEnv(name, "");
  vi.stubEnv("NEXT_PUBLIC_TREASURY_WALLET", "0x52908400098527886E0F7030069857D2E4169EE7");
  mockProviders(() => new Response(null, { status: 500 }));
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("free keys without a wallet", () => {
  it("are made at once and tied to an HttpOnly browser cookie", async () => {
    const res = await make();
    expect(res.status).toBe(201);
    expect(res.headers.get("set-cookie")).toMatch(new RegExp(`^${BROWSER_COOKIE}=anon.*; Path=/;.*Secure; HttpOnly; SameSite=lax`, "i"));
    const { key, secret } = await res.clone().json();
    expect(secret).toMatch(/^unio_sk_[0-9a-f]{32}$/);
    expect(key).toMatchObject({ name: "My Free Key", spendCapUsd: 0 });

    const me = cookieOf(res);
    const second = await make({ ...FREE, job: "writing" }, me);
    expect(cookieOf(second)).toEqual(me);
    expect((await keysOf(me)).map((k) => k.name).sort()).toEqual(["My Free Key", "Writing and Research Free Stack"]);
  });

  it("can be changed and revoked by that browser only", async () => {
    const made = await make();
    const me = cookieOf(made);
    const { id } = (await made.json()).key;
    const other = cookieOf(await make());
    expect(await keysOf(other)).toHaveLength(1);
    expect(await keysOf({})).toEqual([]);
    for (const stranger of [other, signedIn(wallet("anon_stranger"))]) {
      expect((await getKey(get("", stranger), ctx(id))).status).toBe(404);
      expect((await patchKey(post({ job: "coding" }, stranger), ctx(id))).status).toBe(404);
      expect((await revokeKey(get("", stranger), ctx(id))).status).toBe(404);
    }
    expect(await (await patchKey(post({ job: "coding" }, me), ctx(id))).json()).toMatchObject({ id, job: "coding" });
    expect(await code(await patchKey(post(PAID, me), ctx(id)))).toEqual([402, "free_key_only"]);
    expect(await (await revokeKey(get("", me), ctx(id))).json()).toMatchObject({ id, revoked: true });
  });

  it("stay listed when a wallet connects, but don't move to it", async () => {
    const made = await make();
    const browser = cookieOf(made).Cookie;
    const owner = signedIn(wallet("anon_then_wallet")).Cookie;
    const both = { Cookie: `${owner}; ${browser}` };
    const mine = await make(FREE, both);
    expect(mine.headers.get("set-cookie")).toBeNull();
    expect((await mine.json()).key.name).toBe("My Free Key 2");
    expect((await keysOf(both)).map((k) => k.name).sort()).toEqual(["My Free Key", "My Free Key 2"]);
    expect((await keysOf({ Cookie: owner })).map((k) => k.name)).toEqual(["My Free Key 2"]);
    expect((await keysOf({ Cookie: browser })).map((k) => k.name)).toEqual(["My Free Key"]);
  });

  it("can't be reached with a forged cookie, or one cookie used as the other", async () => {
    const value = cookieOf(await make()).Cookie.slice(BROWSER_COOKIE.length + 1);
    const [id] = value.split(".");
    const address = wallet("anon_forged");
    const session = signedIn(address).Cookie.slice(SESSION_COOKIE.length + 1);
    for (const Cookie of [`${BROWSER_COOKIE}=${id}`, `${BROWSER_COOKIE}=${id}.${"0".repeat(64)}`, `${BROWSER_COOKIE}=${address}.${"0".repeat(64)}`, `${BROWSER_COOKIE}=${session}`, `${SESSION_COOKIE}=${value}`]) {
      expect(await keysOf({ Cookie }), Cookie).toEqual([]);
    }
  });

  it("survive the cookie's new name: the older cookie works and is copied to the current one", async () => {
    const made = await make();
    const { id } = (await made.clone().json()).key;
    const current = cookieOf(made);
    const fresh = made.headers.get("set-cookie")!.replace(/Expires=[^;]+/, "");
    const older = { Cookie: current.Cookie.replace(BROWSER_COOKIE, OLD_BROWSER_COOKIE) };
    const both = { Cookie: `${older.Cookie}; ${signedIn(wallet("anon_older_cookie")).Cookie}` };
    const answers = [
      await listKeys(get("", older)),
      await getKey(get("", older), ctx(id)),
      await patchKey(post({ job: "coding" }, older), ctx(id)),
      await make(FREE, older),
      await make(FREE, both),
      await revokeKey(get("", older), ctx(id)),
    ];
    expect(answers.map((r) => r.status)).toEqual([200, 200, 200, 201, 201, 200]);
    // Same value and settings as a new cookie
    for (const res of answers) expect(res.headers.get("set-cookie")?.replace(/Expires=[^;]+/, "")).toBe(fresh);
    expect((await keysOf(current)).map((k) => k.id)).toEqual((await keysOf(older)).map((k) => k.id));

    // With both cookies the current one wins, and a forged older one is ignored
    const other = cookieOf(await make());
    expect(await keysOf({ Cookie: `${older.Cookie}; ${other.Cookie}` })).toHaveLength(1);
    expect((await getKey(get("", { Cookie: `${older.Cookie}; ${current.Cookie}` }), ctx(id))).headers.get("set-cookie")).toBeNull();
    const forged = await listKeys(get("", { Cookie: `${OLD_BROWSER_COOKIE}=anon_${"0".repeat(32)}.${"0".repeat(64)}` }));
    expect((await forged.json()).keys).toEqual([]);
    expect(forged.headers.get("set-cookie")).toBeNull();
  });

  it("never include paid models, with or without a transaction", async () => {
    const browser = cookieOf(await make());
    for (const body of [PAID, { ...PAID, txHash: `0x${"1".repeat(64)}` }, { job: "coding" }]) {
      expect(await code(await make(body, browser))).toEqual([401, "wallet_required"]);
    }
    expect(await keysOf(browser)).toHaveLength(1);
  });

  it("can't be made by another site's form", async () => {
    const res = await make(FREE, { "sec-fetch-site": "cross-site" });
    expect(res.headers.get("set-cookie")).toBeNull();
    expect(await code(res)).toEqual([403, "cross_site"]);
  });

  it("are limited to 5 active per browser", async () => {
    const me = cookieOf(await make());
    for (let i = 1; i < 5; i++) expect((await make(FREE, me)).status).toBe(201);
    expect(await code(await make(FREE, me))).toEqual([409, "key_limit_reached"]);
  });

  it("are limited per IP address each day, even with new cookies, and refused requests don't count", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    const from = (ip: string, headers: Headers = {}) => ({ "x-real-ip": ip, ...headers });
    expect((await make({ ...FREE, name: "no/slashes" }, from("203.0.113.7"))).status).toBe(400);
    for (let i = 0; i < ANONYMOUS_KEY_LIMIT; i++) expect((await make(FREE, from("203.0.113.7"))).status).toBe(201);
    const res = await make(FREE, from("203.0.113.7"));
    expect(Number(res.headers.get("retry-after"))).toBeGreaterThan(0);
    expect(await code(res)).toEqual([429, "rate_limited"]);
    expect((await make(FREE, from("203.0.113.8"))).status).toBe(201);
    expect((await make(FREE, from("203.0.113.7", signedIn(wallet("anon_limit"))))).status).toBe(201);
    vi.setSystemTime(Date.now() + 24 * 3_600_000);
    expect((await make(FREE, from("203.0.113.7"))).status).toBe(201);
  });
});

it("default names are always valid and never taken", () => {
  for (const job of [...JOB_IDS, null]) {
    for (const free of [true, false]) expect(createKeySchema.safeParse({ name: defaultKeyName(job, free, []) }).success).toBe(true);
  }
  expect(defaultKeyName("coding", true, ["coding free stack", "Coding Free Stack 2"])).toBe("Coding Free Stack 3");
  expect(defaultKeyName("coding", false, [])).toBe("Coding Stack");
});
