"use client";

import Link from "next/link";
import { useEffect, useId, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import { ApiClientError, testKey, type KeyTest } from "@/lib/api-client";

const STARTERS = ["Explain what an API key is in one sentence", "Write a haiku about AI models", "Give me 3 startup name ideas"];

/** Free models can take about 20 seconds, so the button changes its words to show it isn't stuck. */
const SLOW_MS = 5000;

const friendly = (err: unknown): string => {
  if (!(err instanceof ApiClientError)) return "Something went wrong. Try again.";
  return err.status === 429 ? "You’ve hit today’s free limit. Try again later." : err.message;
};

type State = { step: "idle" } | { step: "busy" } | { step: "done"; test: KeyTest } | { step: "failed"; message: string };

/** Sends one real request with a key that was just made. The key stays in memory: it is only ever sent as that request's Authorization header. */
export default function KeyTester({ secret }: { secret: string }) {
  const id = useId();
  const [prompt, setPrompt] = useState("");
  const [state, setState] = useState<State>({ step: "idle" });
  /** The request under way. A ref, so two quick taps can't send two. */
  const running = useRef<AbortController | null>(null);
  useEffect(() => () => running.current?.abort(), []);
  const busy = state.step === "busy";
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    if (!busy) return;
    const timer = window.setTimeout(() => setSlow(true), SLOW_MS);
    return () => {
      window.clearTimeout(timer);
      setSlow(false);
    };
  }, [busy]);

  const send = async () => {
    const text = prompt.trim();
    if (!text || running.current) return;
    const request = new AbortController();
    running.current = request;
    setState({ step: "busy" });
    let next: State;
    try {
      next = { step: "done", test: await testKey(secret, text, request.signal) };
    } catch (err) {
      next = { step: "failed", message: friendly(err) };
    }
    running.current = null;
    if (!request.signal.aborted) setState(next);
  };

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    void send();
  };
  // Enter sends, Shift+Enter starts a new line
  const onKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key !== "Enter" || e.shiftKey || e.nativeEvent.isComposing) return;
    e.preventDefault();
    void send();
  };

  return (
    <section className="ig-try" aria-labelledby={`${id}-title`}>
      <h3 id={`${id}-title`} className="ig-try__title">
        Try it now
      </h3>
      <p className="ig-try__text">Ask something and see your new key answer, right here.</p>
      <form onSubmit={onSubmit}>
        <div className="ig-try__starters">
          {STARTERS.map((s) => (
            <button key={s} type="button" className="ig-try__starter" onClick={() => setPrompt(s)}>
              {s}
            </button>
          ))}
        </div>
        <textarea
          className="ig-input ig-try__box"
          aria-label="Test prompt"
          placeholder="Ask anything…"
          rows={2}
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
          onKeyDown={onKeyDown}
        />
        <button type="submit" className={`btn-primary ig-try__send${busy ? " is-busy" : ""}`} disabled={busy || !prompt.trim()}>
          {busy && <span className="ig-try__spinner" aria-hidden="true" />}
          {!busy ? "Send test" : slow ? "Still thinking…" : "Routing…"}
        </button>
      </form>

      <div className="ig-try__result" role="status">
        {state.step === "failed" && <p className="ig-error">{state.message}</p>}
        {state.step === "done" && (
          <>
            <p className="ig-try__reply">{state.test.reply}</p>
            <p className="ig-try__meta">
              Answered by <strong>{state.test.model}</strong> in {state.test.seconds.toFixed(1)}s
            </p>
            {state.test.switched && (
              <p className="ig-try__meta">
                Switched models automatically{state.test.switchReason && ` (${state.test.switchReason})`}
              </p>
            )}
            <Link className="link-quiet ig-try__next" href="/integrations">
              Now plug it into your app →
            </Link>
          </>
        )}
      </div>
    </section>
  );
}
