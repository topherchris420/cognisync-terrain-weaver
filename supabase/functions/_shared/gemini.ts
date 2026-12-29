export type GeminiResult =
  | { ok: true; content: string; model: string }
  | { ok: false; status: number };

/** The main model, then its backups, without repeats. */
export function geminiModels(main: string, backups: string): string[] {
  return [...new Set([main, ...backups.split(",")].map((model) => model.trim()).filter(Boolean))];
}

/** Waits, or rejects as soon as the signal is aborted. */
function pause(ms: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal.aborted) return reject(signal.reason);
    const timer = setTimeout(resolve, ms);
    signal.addEventListener("abort", () => {
      clearTimeout(timer);
      reject(signal.reason);
    }, { once: true });
  });
}

/**
 * Asks the main model and brings in the backups, one every staggerMs, only while
 * there is no answer yet. The first answer wins and cancels the rest.
 *
 * "Overloaded" errors (5xx) usually pass within seconds, so each model is retried
 * with growing pauses, and a backup that hangs does not hold up those retries. A
 * model that is rate-limited (429), retired (404) or stuck for timeoutMs is not
 * asked again. Any other error, such as a refused key, would be the same
 * everywhere and ends the call.
 *
 * budgetMs limits the whole call: a scan makes two of them and has to finish
 * within the platform's limit. The result names the model that answered, because
 * the scan response reports it.
 */
export async function generateWithGemini(options: {
  models: string[];
  apiKey: string;
  apiBase: string;
  body: unknown;
  timeoutMs?: number;
  budgetMs?: number;
  staggerMs?: number;
  retryDelayMs?: number;
  fetcher?: typeof fetch;
}): Promise<GeminiResult> {
  const stop = new AbortController();
  let failure = 503;
  const giveUp = (status: number) => {
    failure = status;
    stop.abort();
  };
  const budget = setTimeout(() => giveUp(504), options.budgetMs ?? 30_000);

  const ask = async (model: string): Promise<{ status: number; content?: string }> => {
    const request = new AbortController();
    const cancel = () => request.abort();
    const timer = setTimeout(cancel, options.timeoutMs ?? 20_000);
    stop.signal.addEventListener("abort", cancel, { once: true });
    try {
      const response = await (options.fetcher ?? fetch)(`${options.apiBase}/models/${model}:generateContent`, {
        method: "POST",
        headers: { "x-goog-api-key": options.apiKey, "Content-Type": "application/json" },
        body: JSON.stringify(options.body),
        signal: request.signal,
      });
      if (!response.ok) return { status: response.status };
      const data = await response.json();
      const content = data?.candidates?.[0]?.content?.parts
        ?.map((part: { text?: string }) => part.text ?? "")
        .join("");
      return content ? { status: 200, content } : { status: 502 };
    } catch {
      return { status: 504 };
    } finally {
      clearTimeout(timer);
      stop.signal.removeEventListener("abort", cancel);
    }
  };

  const askUntilAnswered = async (model: string, position: number): Promise<GeminiResult> => {
    await pause(position * (options.staggerMs ?? 4_000), stop.signal);
    for (let attempt = 0; ; attempt++) {
      const { status, content } = await ask(model);
      if (content) return { ok: true, content, model };
      if (stop.signal.aborted) throw new Error("Stopped");
      // Never log provider error bodies: they may contain sensitive data.
      console.error(`${model} did not answer: status ${status}`);
      failure = status;
      if (status === 429 || status === 404 || status === 504) throw new Error("Model unavailable");
      if (status < 500) giveUp(status);
      await pause((options.retryDelayMs ?? 1_000) * 2 ** Math.min(attempt, 3), stop.signal);
    }
  };

  try {
    return await Promise.any(options.models.map(askUntilAnswered));
  } catch {
    return { ok: false, status: failure };
  } finally {
    clearTimeout(budget);
    stop.abort();
  }
}
