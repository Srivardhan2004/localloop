export interface GeminiGroundedResult {
  usedGemini: boolean;
  model: string;
  text: string | null;
  fallbackReason: string | null;
}

export const DEFAULT_GEMINI_MODEL = "gemini-3.5-flash-lite";

export function getConfiguredAiModelInfo() {
  const apiKey = (process.env.GEMINI_API_KEY || "").trim();
  const model = (process.env.GEMINI_MODEL || DEFAULT_GEMINI_MODEL).trim();
  return {
    geminiConfigured: Boolean(apiKey),
    activeModel: apiKey ? model : "grounded_sql",
    geminiModel: model,
  };
}

/**
 * Calls Google Gemini (gemini-3.5-flash-lite by default) with a strict 5.5s timeout
 * so chat replies stay snappy and never hang on Vercel serverless routes.
 */
export async function callGroundedGemini(params: {
  prompt: string;
  maxOutputTokens?: number;
  temperature?: number;
}): Promise<GeminiGroundedResult> {
  const apiKey = (process.env.GEMINI_API_KEY || "").trim();
  const primaryModel = (process.env.GEMINI_MODEL || DEFAULT_GEMINI_MODEL).trim();

  if (!apiKey) {
    return {
      usedGemini: false,
      model: "grounded_sql",
      text: null,
      fallbackReason: "GEMINI_API_KEY is not set in environment variables.",
    };
  }

  const candidateModels =
    primaryModel === "gemini-flash-lite-latest"
      ? [primaryModel]
      : [primaryModel, "gemini-flash-lite-latest"];

  let lastFallbackReason = "Gemini request failed.";

  try {
    for (const model of candidateModels) {
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            contents: [
              {
                role: "user",
                parts: [{ text: params.prompt }],
              },
            ],
            generationConfig: {
              temperature: params.temperature ?? 0.2,
              maxOutputTokens: params.maxOutputTokens ?? 350,
            },
          }),
          signal: AbortSignal.timeout(5500),
        }
      );

      if (!res.ok) {
        const errText = await res.text().catch(() => "");
        lastFallbackReason = `Gemini HTTP ${res.status}${errText ? `: ${errText.slice(0, 120)}` : ""}`;
        if (res.status === 404) {
          continue;
        }
        return {
          usedGemini: false,
          model: "grounded_sql",
          text: null,
          fallbackReason: lastFallbackReason,
        };
      }

      const json = (await res.json()) as {
        candidates?: Array<{
          content?: { parts?: Array<{ text?: string }> };
        }>;
      };
      const text = json.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
      if (!text) {
        return {
          usedGemini: false,
          model: "grounded_sql",
          text: null,
          fallbackReason: "Gemini returned an empty candidate.",
        };
      }

      return {
        usedGemini: true,
        model,
        text,
        fallbackReason: null,
      };
    }

    return {
      usedGemini: false,
      model: "grounded_sql",
      text: null,
      fallbackReason: lastFallbackReason,
    };
  } catch (err) {
    const message =
      err instanceof Error && err.name === "TimeoutError"
        ? "Gemini timed out (>5.5s)"
        : err instanceof Error
          ? err.message
          : "Network error reaching Gemini";
    return {
      usedGemini: false,
      model: "grounded_sql",
      text: null,
      fallbackReason: message,
    };
  }
}
