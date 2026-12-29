// Edge function: analyze-terrain
// - Accepts a satellite JPEG (data URL) + map viewport metadata
// - Uses Gemini 3.5 Flash-Lite directly when GEMINI_API_KEY is configured, and
//   the backup Flash models when it is busy
//   (with the existing Lovable gateway retained as a backward-compatible fallback)
// - Computes an Urban Absorption Score and generates adaptation recommendations
// - Persists the result to the public.analyses table
// - Returns the newly inserted row
// - diagnostic_only: classification only (synthetic diagnostic benchmark).
//   Same prompt and normalisation; no recommendations, NOTHING persisted.
//
// Configured with verify_jwt = false so anonymous visitors can submit scans.
// See security memory: this is an intentional public-demo posture.

import { createClient } from "npm:@supabase/supabase-js@2.110.2";
import { corsHeaders } from "npm:@supabase/supabase-js@2.110.2/cors";
import { generateRecommendations } from "../_shared/recommendations.ts";
import { generateWithGemini, geminiModels } from "../_shared/gemini.ts";

import { validateLandCover } from "../_shared/land-cover.ts";

const CLAUDE_MODEL = Deno.env.get("ANTHROPIC_MODEL") ?? "claude-sonnet-5";

// Prefer Google's Gemini API so the project can use the Gemini free tier directly.
// Keep the Lovable gateway as a backward-compatible fallback for existing deployments.
const GEMINI_MODEL = Deno.env.get("GEMINI_MODEL") ?? "gemini-3.5-flash-lite";
const GEMINI_BACKUP_MODELS =
  Deno.env.get("GEMINI_BACKUP_MODELS") ?? "gemini-3.6-flash,gemini-3.8-flash";
// Native generateContent API. The OpenAI-compatible route
// (/v1beta/openai/chat/completions) returns spurious 503 "high demand" errors
// when response_format JSON mode is used, while the native route with
// responseMimeType works reliably on the same model.
const GEMINI_API_BASE =
  Deno.env.get("GEMINI_API_BASE") ??
  "https://generativelanguage.googleapis.com/v1beta";
const LOVABLE_MODEL = Deno.env.get("AI_MODEL") ?? "google/gemini-3.8-flash";
const LOVABLE_API_URL =
  Deno.env.get("AI_GATEWAY_URL") ??
  "https://ai.gateway.lovable.dev/v1/chat/completions";

type AIProvider = {
  name: "gemini" | "lovable";
  apiKey: string;
  model: string;
  url: string;
};

function resolveAIProvider(): AIProvider | null {
  const geminiKey = Deno.env.get("GEMINI_API_KEY");
  if (geminiKey) {
    return {
      name: "gemini",
      apiKey: geminiKey,
      model: GEMINI_MODEL,
      url: GEMINI_API_BASE,
    };
  }

  const lovableKey = Deno.env.get("LOVABLE_API_KEY");
  if (lovableKey) {
    return {
      name: "lovable",
      apiKey: lovableKey,
      model: LOVABLE_MODEL,
      url: LOVABLE_API_URL,
    };
  }

  return null;
}

interface Body {
  name?: string;
  location_label?: string | null;
  center_lat?: number;
  center_lng?: number;
  zoom?: number;
  bbox?: unknown;
  image_data_url: string;
  /**
   * Synthetic diagnostic benchmark: classify the image and return the
   * composition only. Requests omit center_lat/center_lng/zoom, so a
   * deployment that predates this mode rejects them (400) before calling the
   * model or writing anything, and benchmark images can never enter the
   * public scan feed.
   */
  diagnostic_only?: boolean;
}

type LandCover = {
  pavement: number;
  buildings: number;
  vegetation: number;
  water: number;
  soil: number;
};

// KEEP IN SYNC with src/lib/absorption.ts. This runs on Deno and cannot import
// from src/, so the model is duplicated by necessity. A test in
// src/lib/absorption.test.ts parses THIS FILE and fails if the two drift.
//
// Weights are `1 - C`, where C is the Rational Method runoff coefficient used in
// real drainage design (ASCE; Chow, Maidment & Mays). Water carries no weight and
// is excluded from the denominator: open water is the body that RECEIVES runoff,
// not absorption capacity. See the long note in src/lib/absorption.ts.
type AbsorbingKey = "vegetation" | "soil" | "buildings" | "pavement";

const WEIGHTS: Record<AbsorbingKey, number> = {
  vegetation: 0.8,
  soil: 0.7,
  buildings: 0.1,
  pavement: 0.12,
};

const ABSORBING: AbsorbingKey[] = ["vegetation", "soil", "buildings", "pavement"];

function computeAbsorption(c: LandCover): number {
  const land = ABSORBING.reduce((s, k) => s + (Number(c[k]) || 0), 0);
  if (land <= 0) return 0;
  const absorbed = ABSORBING.reduce(
    (s, k) => s + (Number(c[k]) || 0) * WEIGHTS[k],
    0,
  );
  return Math.round((absorbed / land) * 100 * 10) / 10;
}

// Calibrated against 18 real scans spanning Bois de Boulogne (74.7) to Midtown
// Manhattan (14.0). See docs/absorption-calibration.md.
const RISK_BANDS = { moderate: 35, low: 55 };

function classifyFloodRisk(score: number): "low" | "moderate" | "high" {
  if (score >= RISK_BANDS.low) return "low";
  if (score >= RISK_BANDS.moderate) return "moderate";
  return "high";
}

function jsonError(status: number, message: string, extra?: unknown) {
  return new Response(
    JSON.stringify({ error: message, details: extra ?? null }),
    { status, headers: { ...corsHeaders, "Content-Type": "application/json" } },
  );
}

type ChatPart =
  | { type: "text"; text: string }
  | { type: "image_url"; image_url: { url: string } };

function toGeminiBody(payload: Record<string, unknown>) {
  const messages = (payload.messages ?? []) as {
    content: string | ChatPart[];
  }[];
  const parts: Record<string, unknown>[] = [];
  for (const m of messages) {
    const items: ChatPart[] =
      typeof m.content === "string" ? [{ type: "text", text: m.content }] : m.content;
    for (const p of items) {
      if (p.type === "text") parts.push({ text: p.text });
      else {
        const match = p.image_url.url.match(/^data:([^;]+);base64,(.*)$/);
        if (match) parts.push({ inline_data: { mime_type: match[1], data: match[2] } });
      }
    }
  }
  return {
    contents: [{ role: "user", parts }],
    generationConfig: {
      responseMimeType: "application/json",
      temperature: payload.temperature ?? 0.2,
    },
  };
}

function aiError(provider: AIProvider, status: number): Response {
  console.error(`${provider.name} AI request failed with status ${status}`);
  return new Response(
    JSON.stringify({
      error:
        status === 429
          ? "Rate limit exceeded. Try again shortly."
          : status === 402
          ? "AI credits exhausted. Add credits to your workspace."
          : "AI request failed.",
      status,
    }),
    { status, headers: { ...corsHeaders, "Content-Type": "application/json" } },
  );
}

/** `startAt` skips models that were just found busy: pass the one that answered. */
async function callAI(
  payload: Record<string, unknown>,
  provider: AIProvider,
  startAt?: string,
): Promise<{ content: string; model: string }> {
  if (provider.name === "gemini") {
    const models = geminiModels(provider.model, GEMINI_BACKUP_MODELS);
    const result = await generateWithGemini({
      models: models.slice(Math.max(0, models.indexOf(startAt ?? provider.model))),
      apiKey: provider.apiKey,
      apiBase: provider.url,
      body: toGeminiBody(payload),
    });
    if (!result.ok) throw aiError(provider, result.status);
    return { content: result.content, model: result.model };
  }

  const res = await fetch(provider.url, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${provider.apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ ...payload, model: provider.model }),
  });
  if (!res.ok) throw aiError(provider, res.status);
  const content: string | undefined = (await res.json())?.choices?.[0]?.message?.content;
  if (!content) {
    throw new Response(
      JSON.stringify({ error: "AI returned no content." }),
      { status: 502, headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  }
  return { content, model: provider.model };
}

function safeParseJson<T>(raw: string): T | null {
  try {
    return JSON.parse(raw) as T;
  } catch {
    // Try to salvage a JSON object out of a code fence
    const match = raw.match(/\{[\s\S]*\}/);
    if (match) {
      try {
        return JSON.parse(match[0]) as T;
      } catch {
        return null;
      }
    }
    return null;
  }
}

function normalizeCover(raw: Partial<LandCover>): LandCover {
  const keys: (keyof LandCover)[] = [
    "pavement",
    "buildings",
    "vegetation",
    "water",
    "soil",
  ];
  const clean: LandCover = {
    pavement: 0,
    buildings: 0,
    vegetation: 0,
    water: 0,
    soil: 0,
  };
  for (const k of keys) {
    const v = Number(raw[k] ?? 0);
    clean[k] = Number.isFinite(v) && v > 0 ? v : 0;
  }
  const sum = Object.values(clean).reduce((a, b) => a + b, 0);
  if (sum <= 0) return clean;
  // Rescale to 100
  const factor = 100 / sum;
  for (const k of keys) clean[k] = Math.round(clean[k] * factor * 10) / 10;
  // Fix rounding drift on the largest class
  const drift = 100 - Object.values(clean).reduce((a, b) => a + b, 0);
  if (Math.abs(drift) > 0.01) {
    const largest = keys.reduce((a, b) => (clean[a] >= clean[b] ? a : b));
    clean[largest] = Math.round((clean[largest] + drift) * 10) / 10;
  }
  return clean;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  if (req.method !== "POST") return jsonError(405, "Method not allowed");

  const aiProvider = resolveAIProvider();
  if (!aiProvider) {
    return jsonError(
      500,
      "AI provider is not configured. Set GEMINI_API_KEY (preferred) or LOVABLE_API_KEY.",
    );
  }

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const supabaseServiceKey =
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ??
    Deno.env.get("SUPABASE_ANON_KEY");
  if (!supabaseUrl || !supabaseServiceKey)
    return jsonError(500, "Supabase server credentials are missing.");

  let body: Body;
  try {
    body = (await req.json()) as Body;
  } catch {
    return jsonError(400, "Invalid JSON body.");
  }

  if (!body?.image_data_url || !body.image_data_url.startsWith("data:image/")) {
    return jsonError(400, "Missing or invalid image_data_url.");
  }
  const diagnostic = body.diagnostic_only === true;
  if (
    !diagnostic &&
    (typeof body.center_lat !== "number" ||
      typeof body.center_lng !== "number" ||
      typeof body.zoom !== "number")
  ) {
    return jsonError(400, "Missing center_lat, center_lng, or zoom.");
  }

  try {
    // ----- 1. Land cover classification -----
    const classificationPrompt = `You are an urban land-cover classifier analyzing an aerial/satellite view.

Estimate the percentage of the image covered by each class. Percentages MUST be integers or one-decimal numbers and MUST sum to 100.

Classes:
- pavement: roads, parking lots, plazas, driveways (impervious)
- buildings: rooftops of any structure (impervious)
- vegetation: trees, grass, parks, crops, shrubs (permeable)
- water: rivers, lakes, ponds, canals, pools
- soil: bare earth, dirt, sand, unpaved lots (permeable)

Return STRICT JSON only, no prose, no code fence:
{"pavement":number,"buildings":number,"vegetation":number,"water":number,"soil":number,"notes":"one short sentence describing what you saw"}`;

    const classification = await callAI(
      {
        messages: [
          {
            role: "user",
            content: [
              { type: "text", text: classificationPrompt },
              {
                type: "image_url",
                image_url: { url: body.image_data_url },
              },
            ],
          },
        ],
        response_format: { type: "json_object" },
        temperature: 0.2,
      },
      aiProvider,
    );

    const parsed = safeParseJson<Partial<LandCover> & { notes?: string }>(
      classification.content,
    );
    if (!parsed) {
      return jsonError(502, "AI returned unparseable classification.", classification.content);
    }

    let cover: LandCover;
    try {
      cover = normalizeCover(validateLandCover(parsed));
    } catch (error) {
      return jsonError(502, "AI returned invalid land-cover percentages.", error instanceof Error ? error.message : "Invalid composition");
    }
    const aiNotes = typeof parsed.notes === "string" ? parsed.notes : null;

    if (diagnostic) {
      // Synthetic diagnostic benchmark: the composition only, never persisted.
      return new Response(
        JSON.stringify({
          classification: {
            land_cover: cover,
            notes: aiNotes,
            model: classification.model,
            provider: aiProvider.name,
            diagnostic: true,
          },
        }),
        { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    const score = computeAbsorption(cover);
    const risk = classifyFloodRisk(score);

    // ----- 2. Adaptation recommendations -----
    const recPrompt = `You are an urban climate-adaptation advisor.

Given this site:
- Location: ${body.location_label ?? `${body.center_lat?.toFixed(4)}, ${body.center_lng?.toFixed(4)}`}
- Land cover: pavement ${cover.pavement}%, buildings ${cover.buildings}%, vegetation ${cover.vegetation}%, water ${cover.water}%, soil ${cover.soil}%
- Urban Absorption Score: ${score}/100
- Flood risk band: ${risk}

Recommend 4 climate-adaptation interventions that would meaningfully improve permeability, reduce runoff, and mitigate flooding for THIS site profile.
Treat the score as a screening estimate, not a validated flood forecast. Do not invent drainage capacity, GIS observations, costs, or quantified improvement claims not supplied above.

Return STRICT JSON only:
{"recommendations":[
  {"title":"short title","description":"1-2 sentence rationale specific to the site","priority":"high|medium|low","category":"green|blue|gray"}
]}

Use category "green" for vegetation/bioswales, "blue" for water storage/drainage, "gray" for engineered concrete solutions.`;

    let adviceModel = classification.model;
    const advice = await generateRecommendations({
      prompt: recPrompt,
      apiKey: Deno.env.get("ANTHROPIC_API_KEY"),
      model: CLAUDE_MODEL,
      fallbackProvider: aiProvider.name,
      fallback: async () => {
        const answer = await callAI(
          {
            messages: [{ role: "user", content: recPrompt }],
            response_format: { type: "json_object" },
            temperature: 0.5,
          },
          aiProvider,
          classification.model,
        );
        adviceModel = answer.model;
        return answer.content;
      },
    }).catch(() => {
      // The land cover and score are already valid, so keep the scan without advice.
      console.error("No provider returned usable recommendations");
      return { recommendations: [], provider: "unavailable", model: null };
    });
    const recommendations = advice.recommendations;

    // ----- 3. Persist -----
    const supabase = createClient(supabaseUrl, supabaseServiceKey);
    const { data: inserted, error: dbError } = await supabase
      .from("analyses")
      .insert({
        name: (body.name || "Untitled site").slice(0, 120),
        location_label: body.location_label?.slice(0, 200) ?? null,
        center_lat: body.center_lat,
        center_lng: body.center_lng,
        zoom: body.zoom,
        bbox: body.bbox ?? null,
        // We do NOT persist the full data URL to keep row size sane.
        image_data_url: null,
        land_cover: cover,
        absorption_score: score,
        flood_risk: risk,
        recommendations,
        ai_notes: aiNotes,
        status: "complete",
      })
      .select("*")
      .single();

    if (dbError) {
      console.error("DB insert failed:", dbError);
      return jsonError(500, "Failed to persist analysis.", dbError.message);
    }

    return new Response(JSON.stringify({
      analysis: inserted,
      providers: { classification: aiProvider.name, classification_model: classification.model,
        recommendations: advice.provider, recommendation_model: advice.model === undefined ? adviceModel : advice.model },
    }), {
      status: 200,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (thrown) {
    if (thrown instanceof Response) return thrown;
    console.error("analyze-terrain unexpected error:", thrown);
    return jsonError(500, "Unexpected server error.", String(thrown));
  }
});
