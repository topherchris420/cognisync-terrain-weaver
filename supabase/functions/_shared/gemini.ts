export type GeminiResult =
  | { ok: true; content: string; model: string }
  | { ok: false; status: number };

/** The main model, then its backups, without repeats. */
export function geminiModels(main: string, backups: string): string[] {
  return [...new Set([main, ...backups.split(",")].map((model) => model.trim()).filter(Boolean))];
}

/**
 * Asks the models in order until one answers. "Overloaded" errors (5xx) usually
 * pass within seconds, so each model gets a second try after a short pause, and
 * the whole list is gone through twice. A model that is rate-limited (429),
 * retired (404) or stuck is not asked again. Any other error, such as a refused
 * key, would be the same everywhere and ends the attempt.
 *
 * A request is abandoned after timeoutMs and the whole call after budgetMs: a
 * scan makes two of these calls and has to finish within the platform's limit.
 * The result names the model that answered, because the scan response reports it.
 */
export async function generateWithGemini(options: {
  models: string[];
  apiKey: string;
  apiBase: string;
  body: unknown;
  timeoutMs?: number;
  budgetMs?: number;
  retryDelayMs?: number;
  fetcher?: typeof fetch;
}): Promise<GeminiResult> {
  const deadline = Date.now() + (options.budgetMs ?? 45_000);
  const round = options.models.flatMap((model) => [model, model]);
  const dropped = new Set<string>();
  let previous = "";
  let status = 503;
  for (const model of [...round, ...round]) {
    if (dropped.has(model)) continue;
    if (model === previous) await new Promise((resolve) => setTimeout(resolve, options.retryDelayMs ?? 1_500));
    previous = model;
    const remaining = deadline - Date.now();
    if (remaining <= 0) break;
    try {
      const response = await (options.fetcher ?? fetch)(`${options.apiBase}/models/${model}:generateContent`, {
        method: "POST",
        headers: { "x-goog-api-key": options.apiKey, "Content-Type": "application/json" },
        body: JSON.stringify(options.body),
        signal: AbortSignal.timeout(Math.min(options.timeoutMs ?? 20_000, remaining)),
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
        if (status === 429 || status === 404) dropped.add(model);
        else if (status < 500) return { ok: false, status };
      }
    } catch {
      status = 504;
      dropped.add(model);
    }
    // Never log provider error bodies: they may contain sensitive data.
    console.error(`${model} did not answer: status ${status}`);
  }
  return { ok: false, status };
}
