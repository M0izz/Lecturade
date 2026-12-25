import {
  GoogleGenAI,
  type ContentListUnion,
  type GenerateContentConfig,
} from "@google/genai";

const MODEL_FALLBACK_ORDER = [
  "gemini-2.5-flash",
  "gemini-2.5-flash-lite",
] as const;

function isTransientModelOverload(error: unknown): boolean {
  const msg = error instanceof Error ? error.message : String(error);
  return (
    msg.includes("503") ||
    msg.includes("UNAVAILABLE") ||
    msg.includes("high demand") ||
    msg.includes("429") ||
    msg.includes("RESOURCE_EXHAUSTED")
  );
}

export async function generateStructuredJson(
  apiKey: string,
  contents: ContentListUnion,
  config: Omit<GenerateContentConfig, "responseMimeType">,
): Promise<string> {
  const ai = new GoogleGenAI({ apiKey });
  let lastError: unknown;

  for (const model of MODEL_FALLBACK_ORDER) {
    try {
      const response = await ai.models.generateContent({
        model,
        contents,
        config: {
          ...config,
          responseMimeType: "application/json",
          // Disable slow thinking tokens on 2.5-flash so serverless generation stays fast (< 6s)
          ...(model === "gemini-2.5-flash"
            ? { thinkingConfig: { thinkingBudget: 0 } }
            : {}),
        },
      });
      const text = response.text?.trim();
      if (text) return text;
      lastError = new Error(`Model ${model} returned an empty response.`);
    } catch (error) {
      lastError = error;
      if (!isTransientModelOverload(error)) {
        throw error;
      }
    }
  }

  throw lastError instanceof Error
    ? lastError
    : new Error("All Gemini models failed to respond.");
}
