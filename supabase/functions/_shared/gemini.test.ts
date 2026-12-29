import { describe, expect, it, vi } from "vitest";
import { generateWithGemini, geminiModels } from "./gemini";

const answer = (text: string) =>
  new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text }] } }] }));
const options = { apiKey: "test-only", apiBase: "https://gemini.test/v1beta", body: {}, models: ["main", "backup", "last"] };
const modelsCalled = (fetcher: ReturnType<typeof vi.fn>) =>
  fetcher.mock.calls.map(([url]) => String(url).match(/models\/(.+):generateContent/)?.[1]);

describe("Gemini model fallback", () => {
  it("uses only the main model when it answers", async () => {
    const fetcher = vi.fn(async () => answer("ok"));
    expect(await generateWithGemini({ ...options, fetcher })).toEqual({ ok: true, content: "ok", model: "main" });
    expect(modelsCalled(fetcher)).toEqual(["main"]);
  });

  it.each([429, 500, 503, 404])("moves to the next model on HTTP %s and names the one that answered", async (status) => {
    const fetcher = vi.fn()
      .mockResolvedValueOnce(new Response("busy", { status }))
      .mockResolvedValueOnce(answer("ok"));
    expect(await generateWithGemini({ ...options, fetcher })).toEqual({ ok: true, content: "ok", model: "backup" });
  });

  it("stops waiting for a model that never answers", async () => {
    const fetcher = vi.fn((url: string, init: RequestInit) =>
      url.includes("/main:")
        ? new Promise<Response>((_, reject) => init.signal!.addEventListener("abort", () => reject(init.signal!.reason)))
        : Promise.resolve(answer("ok")));
    expect(await generateWithGemini({ ...options, fetcher: fetcher as unknown as typeof fetch, timeoutMs: 10 }))
      .toEqual({ ok: true, content: "ok", model: "backup" });
  });

  it("moves on when a model returns no text", async () => {
    const fetcher = vi.fn().mockResolvedValueOnce(new Response("{}")).mockResolvedValueOnce(answer("ok"));
    expect(await generateWithGemini({ ...options, fetcher })).toMatchObject({ ok: true, model: "backup" });
  });

  it.each([400, 401, 403])("does not try other models on HTTP %s, which they would refuse too", async (status) => {
    const fetcher = vi.fn(async () => new Response("no", { status }));
    expect(await generateWithGemini({ ...options, fetcher })).toEqual({ ok: false, status });
    expect(fetcher).toHaveBeenCalledTimes(1);
  });

  it("reports the last failure once every model has failed", async () => {
    const fetcher = vi.fn(async () => new Response("busy", { status: 503 }));
    expect(await generateWithGemini({ ...options, fetcher })).toEqual({ ok: false, status: 503 });
    expect(modelsCalled(fetcher)).toEqual(["main", "backup", "last"]);
  });
});

describe("geminiModels", () => {
  it("puts the main model first and never repeats one", () => {
    expect(geminiModels("a", " b, a ,,c ")).toEqual(["a", "b", "c"]);
  });
});
