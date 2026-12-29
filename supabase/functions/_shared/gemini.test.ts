import { describe, expect, it, vi } from "vitest";
import { generateWithGemini, geminiModels } from "./gemini";

const answer = (text: string) =>
  new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text }] } }] }));
const options = { apiKey: "test-only", apiBase: "https://gemini.test/v1beta", body: {}, models: ["main", "backup", "last"], retryDelayMs: 1, staggerMs: 30 };
const busy = (status = 503) => new Response("busy", { status });
/** A request that never answers until it is cancelled. */
const stuck = (init: RequestInit) =>
  new Promise<Response>((_, reject) => init.signal!.addEventListener("abort", () => reject(init.signal!.reason)));
/** Answers per model; `call` counts that model's requests from 1. */
const byModel = (replies: Record<string, (init: RequestInit, call: number) => Response | Promise<Response>>) => {
  const calls: Record<string, number> = {};
  return vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
    const model = String(url).match(/models\/(.+):generateContent/)![1];
    calls[model] = (calls[model] ?? 0) + 1;
    return replies[model](init!, calls[model]);
  });
};
const modelsCalled = (fetcher: ReturnType<typeof vi.fn>) =>
  fetcher.mock.calls.map(([url]) => String(url).match(/models\/(.+):generateContent/)?.[1]);

describe("Gemini model fallback", () => {
  it("uses only the main model when it answers", async () => {
    const fetcher = byModel({ main: () => answer("ok") });
    expect(await generateWithGemini({ ...options, fetcher })).toEqual({ ok: true, content: "ok", model: "main" });
    expect(modelsCalled(fetcher)).toEqual(["main"]);
  });

  it.each([500, 503])("tries a model again after a brief HTTP %s", async (status) => {
    const fetcher = byModel({ main: (_, call) => (call < 3 ? busy(status) : answer("ok")) });
    expect(await generateWithGemini({ ...options, fetcher })).toEqual({ ok: true, content: "ok", model: "main" });
    expect(modelsCalled(fetcher)).toEqual(["main", "main", "main"]);
  });

  it("tries again when a model returns no text", async () => {
    const fetcher = byModel({ main: (_, call) => (call === 1 ? new Response("{}") : answer("ok")) });
    expect(await generateWithGemini({ ...options, fetcher })).toMatchObject({ ok: true, model: "main" });
  });

  it.each([429, 404])("leaves a model alone after HTTP %s and names the backup that answered", async (status) => {
    const fetcher = byModel({ main: () => busy(status), backup: () => answer("ok") });
    expect(await generateWithGemini({ ...options, fetcher })).toEqual({ ok: true, content: "ok", model: "backup" });
    expect(modelsCalled(fetcher)).toEqual(["main", "backup"]);
  });

  it("asks a backup while the main model is stuck", async () => {
    const fetcher = byModel({ main: stuck, backup: () => answer("ok") });
    expect(await generateWithGemini({ ...options, fetcher })).toEqual({ ok: true, content: "ok", model: "backup" });
  });

  it("keeps retrying the main model while the backups are stuck, then cancels them", async () => {
    const cancelled: string[] = [];
    const hang = (name: string) => (init: RequestInit) => {
      init.signal!.addEventListener("abort", () => cancelled.push(name));
      return stuck(init);
    };
    const started = Date.now();
    const fetcher = byModel({
      main: () => (Date.now() - started < 90 ? busy() : answer("ok")),
      backup: hang("backup"),
      last: hang("last"),
    });
    expect(await generateWithGemini({ ...options, fetcher })).toEqual({ ok: true, content: "ok", model: "main" });
    expect(cancelled.sort()).toEqual(["backup", "last"]);
  });

  it.each([400, 401, 403])("stops at once on HTTP %s, which every model would return", async (status) => {
    const fetcher = byModel({ main: () => busy(status) });
    expect(await generateWithGemini({ ...options, fetcher })).toEqual({ ok: false, status });
    expect(fetcher).toHaveBeenCalledTimes(1);
  });

  it("reports the rate limit once every model has reached it", async () => {
    const limited = () => busy(429);
    const fetcher = byModel({ main: limited, backup: limited, last: limited });
    expect(await generateWithGemini({ ...options, fetcher })).toEqual({ ok: false, status: 429 });
    expect(modelsCalled(fetcher)).toEqual(["main", "backup", "last"]);
  });

  it("gives up at the overall time limit", async () => {
    const fetcher = byModel({ main: () => busy(), backup: stuck, last: stuck });
    const started = Date.now();
    expect(await generateWithGemini({ ...options, fetcher, budgetMs: 100 })).toEqual({ ok: false, status: 504 });
    expect(Date.now() - started).toBeLessThan(1_000);
  });
});

describe("geminiModels", () => {
  it("puts the main model first and never repeats one", () => {
    expect(geminiModels("a", " b, a ,,c ")).toEqual(["a", "b", "c"]);
  });
});
