import { describe, expect, it, vi } from "vitest";
import { generateWithGemini, geminiModels } from "./gemini";

const answer = (text: string) =>
  new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text }] } }] }));
const options = { apiKey: "test-only", apiBase: "https://gemini.test/v1beta", body: {}, models: ["main", "backup", "last"], retryDelayMs: 0 };
const modelsCalled = (fetcher: ReturnType<typeof vi.fn>) =>
  fetcher.mock.calls.map(([url]) => String(url).match(/models\/(.+):generateContent/)?.[1]);

describe("Gemini model fallback", () => {
  it("uses only the main model when it answers", async () => {
    const fetcher = vi.fn(async () => answer("ok"));
    expect(await generateWithGemini({ ...options, fetcher })).toEqual({ ok: true, content: "ok", model: "main" });
    expect(modelsCalled(fetcher)).toEqual(["main"]);
  });

  it.each([429, 404])("moves straight to the next model on HTTP %s and names the one that answered", async (status) => {
    const fetcher = vi.fn()
      .mockResolvedValueOnce(new Response("no", { status }))
      .mockResolvedValueOnce(answer("ok"));
    expect(await generateWithGemini({ ...options, fetcher })).toEqual({ ok: true, content: "ok", model: "backup" });
    expect(modelsCalled(fetcher)).toEqual(["main", "backup"]);
  });

  it.each([500, 503])("gives a model a second try after a brief HTTP %s", async (status) => {
    const fetcher = vi.fn()
      .mockResolvedValueOnce(new Response("busy", { status }))
      .mockResolvedValueOnce(answer("ok"));
    expect(await generateWithGemini({ ...options, fetcher })).toEqual({ ok: true, content: "ok", model: "main" });
  });

  it("returns to the first model when the others are busy or stuck", async () => {
    let mainCalls = 0;
    const fetcher = vi.fn((url: string, init: RequestInit) => {
      if (url.includes("/last:")) {
        return new Promise<Response>((_, reject) => init.signal!.addEventListener("abort", () => reject(init.signal!.reason)));
      }
      if (url.includes("/main:") && ++mainCalls > 2) return Promise.resolve(answer("ok"));
      return Promise.resolve(new Response("busy", { status: 503 }));
    });
    expect(await generateWithGemini({ ...options, fetcher: fetcher as unknown as typeof fetch, timeoutMs: 10 }))
      .toEqual({ ok: true, content: "ok", model: "main" });
    expect(modelsCalled(fetcher)).toEqual(["main", "main", "backup", "backup", "last", "main"]);
  });

  it("stops at the overall time limit", async () => {
    const fetcher = vi.fn((_url: string, init: RequestInit) =>
      new Promise<Response>((_, reject) => init.signal!.addEventListener("abort", () => reject(init.signal!.reason))));
    const started = Date.now();
    expect(await generateWithGemini({ ...options, fetcher: fetcher as unknown as typeof fetch, timeoutMs: 5_000, budgetMs: 30 }))
      .toEqual({ ok: false, status: 504 });
    expect(Date.now() - started).toBeLessThan(1_000);
    expect(modelsCalled(fetcher)).toEqual(["main"]);
  });

  it("stops waiting for a model that never answers", async () => {
    const fetcher = vi.fn((url: string, init: RequestInit) =>
      url.includes("/main:")
        ? new Promise<Response>((_, reject) => init.signal!.addEventListener("abort", () => reject(init.signal!.reason)))
        : Promise.resolve(answer("ok")));
    expect(await generateWithGemini({ ...options, fetcher: fetcher as unknown as typeof fetch, timeoutMs: 10 }))
      .toEqual({ ok: true, content: "ok", model: "backup" });
  });

  it("tries again when a model returns no text", async () => {
    const fetcher = vi.fn().mockResolvedValueOnce(new Response("{}")).mockResolvedValueOnce(answer("ok"));
    expect(await generateWithGemini({ ...options, fetcher })).toMatchObject({ ok: true, content: "ok" });
  });

  it.each([400, 401, 403])("does not try other models on HTTP %s, which they would refuse too", async (status) => {
    const fetcher = vi.fn(async () => new Response("no", { status }));
    expect(await generateWithGemini({ ...options, fetcher })).toEqual({ ok: false, status });
    expect(fetcher).toHaveBeenCalledTimes(1);
  });

  it("gives up after two rounds when every model stays busy", async () => {
    const fetcher = vi.fn(async () => new Response("busy", { status: 503 }));
    expect(await generateWithGemini({ ...options, fetcher })).toEqual({ ok: false, status: 503 });
    const round = ["main", "main", "backup", "backup", "last", "last"];
    expect(modelsCalled(fetcher)).toEqual([...round, ...round]);
  });

  it("asks each model once when all are rate-limited", async () => {
    const fetcher = vi.fn(async () => new Response("limit", { status: 429 }));
    expect(await generateWithGemini({ ...options, fetcher })).toEqual({ ok: false, status: 429 });
    expect(modelsCalled(fetcher)).toEqual(["main", "backup", "last"]);
  });
});

describe("geminiModels", () => {
  it("puts the main model first and never repeats one", () => {
    expect(geminiModels("a", " b, a ,,c ")).toEqual(["a", "b", "c"]);
  });
});
