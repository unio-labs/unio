/**
 * Older key, model and header formats that existing apps still send. SERVER ONLY.
 *
 * They are accepted silently and work exactly like the current ones. Never show
 * them in a page, an answer or an error message, and never import this file
 * from browser code.
 */
import { API_KEY_RE, ROUTER_MODEL } from "@/lib/integrations";

const OLD_API_KEY_RE = /^trg_sk_[0-9a-f]{32}$/;
const OLD_ROUTER_MODEL = "triage/auto";

/** True for a whole key, in the current or the older key format. Both are hashed and looked up the same way. */
export const isApiKey = (token: string): boolean => API_KEY_RE.test(token) || OLD_API_KEY_RE.test(token);

/**
 * The visible start of a key, as people may see it. A key in the older
 * format loses only its brand ("sk_a1b2..."), so what is left can still be found in the real key.
 */
export const shownPrefix = (prefix: string): string => prefix.replace(/^trg_/, "");

/** The model id by its current name. */
export const currentModelId = (model: string): string => (model === OLD_ROUTER_MODEL ? ROUTER_MODEL : model);

/** One of Unio's own request headers, e.g. "policy" for X-Unio-Policy. The older header is read too; the current one wins if both are sent. */
export const unioHeader = (req: Request, name: "policy" | "fallback"): string | undefined =>
  req.headers.get(`x-unio-${name}`)?.trim() || req.headers.get(`x-triage-${name}`)?.trim() || undefined;
