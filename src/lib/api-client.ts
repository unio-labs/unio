/**
 * Browser-side calls to the Unio /api/v1 routes, one typed function each.
 *
 * Every function throws ApiClientError when the server answers with an
 * error (the { error: { code, message, issues } } shape from src/lib/api.ts)
 * or can't be reached, so pages handle failures in one way.
 */
import { ROUTER_MODEL, type ApiKeyRecord, type CreateKeyResponse, type ListKeysResponse } from "@/lib/integrations";
import { MAX_STACK, PREFERRED_FREE, type JobId, type KeyStack, type KnownModel, type RecommendRequest, type RecommendResponse } from "@/lib/smart-router";
import type { PaymentRequiredResponse } from "@/lib/payments";
import { WALLET_REQUIRED, type NonceResponse, type SessionResponse, type VerifyRequest } from "@/lib/auth";
import type { ApiError, ApiIssue } from "@/lib/api";
import type { ListModelsResponse } from "@/types/unio";

const BASE = "/api/v1";

/** Sent to `window` when the server says no wallet is signed in, so the whole page locks at once. */
export const WALLET_REQUIRED_EVENT = "unio:wallet-required";

export class ApiClientError extends Error {
  constructor(
    message: string,
    /** HTTP status, or 0 when the server couldn't be reached. */
    readonly status: number,
    readonly code: string,
    readonly issues: ApiIssue[] = [],
  ) {
    super(message);
    this.name = "ApiClientError";
  }
}

/** The answer with its headers. Most callers only need `request`. */
async function send<T>(path: string, init: RequestInit = {}, okStatuses: number[] = []): Promise<{ data: T; headers: Headers }> {
  let res: Response;
  try {
    res = await fetch(BASE + path, {
      ...init,
      headers: { ...(init.body ? { "Content-Type": "application/json" } : {}), ...init.headers },
    });
  } catch {
    throw new ApiClientError("Couldn't reach the Unio server. Check your connection and try again.", 0, "network_error");
  }
  const data: unknown = await res.json().catch(() => null);
  if (res.ok || okStatuses.includes(res.status)) return { data: data as T, headers: res.headers };
  const err = (data as ApiError | null)?.error;
  if (err?.code === WALLET_REQUIRED) window.dispatchEvent(new Event(WALLET_REQUIRED_EVENT));
  throw new ApiClientError(
    err?.message ?? `The server answered with an error (${res.status}).`,
    res.status,
    err?.code ?? "server_error",
    err?.issues,
  );
}

const request = async <T>(path: string, init?: RequestInit, okStatuses?: number[]): Promise<T> => (await send<T>(path, init, okStatuses)).data;

const json = (method: string, body: unknown): RequestInit => ({ method, body: JSON.stringify(body) });

/* ------------------------------------------------------------------ */
/* Wallet sign-in                                                      */
/* ------------------------------------------------------------------ */

export const getNonce = (): Promise<NonceResponse> => request("/auth/nonce");
export const getSession = (): Promise<SessionResponse> => request("/auth/session");
export const verifySignature = (body: VerifyRequest): Promise<SessionResponse> => request("/auth/verify", json("POST", body));
export const logout = (): Promise<SessionResponse> => request("/auth/logout", { method: "POST" });

/* ------------------------------------------------------------------ */
/* Router                                                              */
/* ------------------------------------------------------------------ */

/** Every model that fits a job, ranked. Needs no wallet. */
export function recommendModels(req: RecommendRequest, signal?: AbortSignal): Promise<RecommendResponse> {
  return request("/router/recommend", { ...json("POST", req), signal });
}

/**
 * Checks the models of a shared link against the live list, and keeps the
 * first MAX_STACK the builder could offer, in order. Throws when the live list
 * is unavailable, because then nothing says which models are real.
 */
export async function checkSharedModels(ids: string[], signal?: AbortSignal): Promise<{ models: KnownModel[]; skipped: number; overLimit: number }> {
  const { source, models: listed }: ListModelsResponse = await request("/models", { signal });
  if (source === "built-in") {
    throw new ApiClientError("The live model list is unavailable right now, so the models in this link can’t be checked.", 503, "models_unavailable");
  }
  // Models without a job are ones the router never offers, such as those about to be retired.
  const usable = new Map(listed.filter((m) => m.job_tags.length).map((m) => [m.id, m]));
  const found = ids.flatMap((id) => usable.get(id) ?? []);
  const kept = found.slice(0, MAX_STACK);

  // The list has no price for models that charge per request; a ranking for a job they do has it.
  const jobs = new Set(kept.filter((m) => m.pricing.blendedPer1M === null).map((m) => m.job_tags[0]));
  const rankings = await Promise.all([...jobs].map((job) => recommendModels({ job }, signal)));
  const ranked = new Map(rankings.flatMap((r) => r.rankedModels).map((m) => [m.id, m]));

  return {
    models: kept.map((m) => ranked.get(m.id) ?? { id: m.id, name: m.name, pricePerMillion: m.pricing.blendedPer1M, pricePerRequest: null }),
    skipped: ids.length - found.length,
    overLimit: found.length - kept.length,
  };
}

/* ------------------------------------------------------------------ */
/* API keys: the signed-in wallet's, and this browser's free ones      */
/* ------------------------------------------------------------------ */

export function listKeys(): Promise<ListKeysResponse> {
  return request("/keys");
}

/** Free models need no wallet, and a key without a name is named after its job. Paid models need `txHash`. Without it the answer is the price to pay (HTTP 402), and no key is made. */
export function createKey(body: { name?: string; txHash?: string } & Partial<KeyStack>): Promise<CreateKeyResponse | PaymentRequiredResponse> {
  return request("/keys", json("POST", body), [402]);
}

/**
 * One click to a free key: the top ":free" models for the job, saved as a
 * preselected stack. Costs $0 and needs no wallet, whatever else is chosen on
 * the page.
 */
export async function createFreeKey(job: JobId | null, customPrompt: string): Promise<CreateKeyResponse> {
  const topFree = async (req: RecommendRequest) => {
    const { source, preselectedModelIds } = await recommendModels({ ...req, filters: ["free"] });
    // While the live list is down it has no free models, so name the usual ones.
    return source === "built-in" ? PREFERRED_FREE : preselectedModelIds.filter((id) => id.endsWith(":free"));
  };
  let stackJob = job;
  let selectedModels = await topFree({ job: job ?? "custom", customPrompt });
  if (!selectedModels.length) {
    // Nothing free does this job, so offer the best free models overall.
    stackJob = null;
    selectedModels = await topFree({ job: "custom" });
  }
  if (!selectedModels.length) throw new ApiClientError("No free models are available right now. Try again in a minute.", 503, "no_free_models");

  const answer = await createKey({ job: stackJob, customPrompt: customPrompt || null, filters: ["free"], routingMode: "preselected", selectedModels });
  if ("key" in answer) return answer;
  throw new ApiClientError("One of these models just stopped being free, so no key was made. Nothing was charged. Try again.", 409, "no_longer_free");
}

/** Changes which models a key uses. The key itself stays the same. */
export function updateKeyStack(id: string, stack: Partial<KeyStack>): Promise<ApiKeyRecord> {
  return request(`/keys/${encodeURIComponent(id)}`, json("PATCH", stack));
}

export function revokeKey(id: string): Promise<ApiKeyRecord> {
  return request(`/keys/${encodeURIComponent(id)}`, { method: "DELETE" });
}

/* ------------------------------------------------------------------ */
/* Trying a key out                                                    */
/* ------------------------------------------------------------------ */

/** Keeps a test answer short, with room for the hidden thinking of reasoning models, which counts too. */
const TEST_MAX_TOKENS = 1000;

export interface KeyTest {
  reply: string;
  model: string;
  /** True if the first model failed and another one answered. */
  switched: boolean;
  switchReason: string | null;
  seconds: number;
}

/**
 * One real request to the gateway with a new key, like the user's own app would
 * send. The key goes in the Authorization header only. Reasoning effort is low,
 * because free reasoning models otherwise often time out or answer with nothing.
 */
export async function testKey(secret: string, prompt: string, signal?: AbortSignal): Promise<KeyTest> {
  const started = performance.now();
  const { data, headers } = await send<{ model?: string; choices?: { message?: { content?: string | null }; finish_reason?: string | null }[] } | null>("/chat/completions", {
    ...json("POST", { model: ROUTER_MODEL, messages: [{ role: "user", content: prompt }], max_tokens: TEST_MAX_TOKENS, reasoning_effort: "low" }),
    headers: { Authorization: `Bearer ${secret}` },
    signal,
  });
  const seconds = (performance.now() - started) / 1000;
  const choice = data?.choices?.[0];
  if (!choice?.message) throw new ApiClientError("The answer didn’t arrive in full. Try again.", 502, "bad_answer");
  const reply = choice.message.content?.trim();
  if (!reply) {
    throw choice.finish_reason === "length"
      ? new ApiClientError("The model ran out of room before answering. Try a shorter question.", 502, "out_of_tokens")
      : new ApiClientError("The model sent back an empty answer. Try again.", 502, "empty_answer");
  }
  return {
    reply,
    model: headers.get("x-unio-model") ?? data?.model ?? ROUTER_MODEL,
    switched: headers.get("x-unio-fallback") === "true",
    switchReason: headers.get("x-unio-fallback-reason"),
    seconds,
  };
}
