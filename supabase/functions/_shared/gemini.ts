export type GeminiResult =
  | { ok: true; content: string; model: string }
  | { ok: false; status: number };

/** The main model, then its backups, without repeats. */
export function geminiModels(main: string, backups: string): string[] {
  return [...new Set([main, ...backups.split(",")].map((model) => model.trim()).filter(Boolean))];
}

// Free-tier limits and outages are per model, so another model can answer when
// one is busy (429, 5xx) or retired (404). Other errors, such as a refused key,
// would be the same everywhere.
const canTryNext = (status: number) => status === 429 || status === 404 || status >= 500;

/**
 * Asks each model in turn until one answers. A stuck request is abandoned after
 * timeoutMs so a visitor is not left waiting on it. The result names the model
 * that answered, because the scan response reports it.
 */
export async function generateWithGemini(options: {
  models: string[];
  apiKey: string;
  apiBase: string;
  body: unknown;
  timeoutMs?: number;
  fetcher?: typeof fetch;
}): Promise<GeminiResult> {
  let status = 503;
  for (const model of options.models) {
    try {
      const response = await (options.fetcher ?? fetch)(`${options.apiBase}/models/${model}:generateContent`, {
        method: "POST",
        headers: { "x-goog-api-key": options.apiKey, "Content-Type": "application/json" },
        body: JSON.stringify(options.body),
        signal: AbortSignal.timeout(options.timeoutMs ?? 20_000),
      });
      if (response.ok) {
        const data = await response.json();
        const content = data?.candidates?.[0]?.content?.parts
          ?.map((part: { text?: string }) => part.text ?? "")
          .join("");
        if (content) return { ok: true, content, model };
        status = 502;
      } else {
        status = response.status;
      }
    } catch {
      status = 504;
    }
    // Never log provider error bodies: they may contain sensitive data.
    console.error(`${model} did not answer: status ${status}`);
    if (!canTryNext(status)) break;
  }
  return { ok: false, status };
}
