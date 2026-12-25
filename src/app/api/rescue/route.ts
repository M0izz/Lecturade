import { NextResponse } from "next/server";
import { GoogleGenAI, Type } from "@google/genai";
import { z } from "zod";
import {
  checkRateLimit,
  getClientIp,
  rateLimitErrorResponse,
} from "@/lib/rate-limit";
import { RescuePayloadSchema } from "@/lib/schemas";

const RescueRequestSchema = z.object({
  conceptTitle: z.string().trim().min(1).max(120),
  conceptSummary: z.string().trim().max(600).optional().default(""),
  failedGame: z.enum(["conceptClash", "mythBuster", "bossFight"]).optional(),
});

const RESCUE_RESPONSE_SCHEMA = {
  type: Type.OBJECT,
  required: ["analogy", "checkQuestion", "options", "correctIndex", "takeaway"],
  properties: {
    analogy: { type: Type.STRING },
    checkQuestion: { type: Type.STRING },
    options: {
      type: Type.ARRAY,
      minItems: 3,
      maxItems: 3,
      items: { type: Type.STRING },
    },
    correctIndex: {
      type: Type.INTEGER,
      enum: [0, 1, 2],
    },
    takeaway: { type: Type.STRING },
  },
};

export async function POST(request: Request) {
  try {
    const ip = getClientIp(request);
    const limit = checkRateLimit({
      key: `rescue:${ip}`,
      maxRequests: 20,
      windowMs: 10 * 60 * 1000,
    });
    if (!limit.allowed) {
      return rateLimitErrorResponse(limit.retryAfterSeconds);
    }

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json(
        { error: "Invalid JSON request body." },
        { status: 400 },
      );
    }

    const parsed = RescueRequestSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid rescue request payload." },
        { status: 400 },
      );
    }

    const apiKey = process.env.GEMINI_API_KEY?.trim();
    if (!apiKey) {
      return NextResponse.json(
        { error: "GEMINI_API_KEY is not configured." },
        { status: 500 },
      );
    }

    const { conceptTitle, conceptSummary, failedGame } = parsed.data;
    const ai = new GoogleGenAI({ apiKey });

    const prompt = `A student just scored Red (< 50%) on the concept "${conceptTitle}"${
      failedGame ? ` during ${failedGame}` : ""
    }.
Concept summary: "${conceptSummary || conceptTitle}".

Return ONLY valid JSON with:
1. "analogy": EXACTLY 2 short plain-English sentences using an everyday real-world analogy so a confused student clicks immediately.
2. "checkQuestion": 1 short multiple-choice comprehension check question based on that analogy and concept.
3. "options": array of EXACTLY 3 concise answer choices.
4. "correctIndex": 0, 1, or 2.
5. "takeaway": 1 crisp sentence reinforcing why the right answer works.`;

    const response = await ai.models.generateContent({
      model: "gemini-2.5-flash",
      contents: prompt,
      config: {
        responseMimeType: "application/json",
        responseSchema: RESCUE_RESPONSE_SCHEMA,
        temperature: 0.4,
      },
    });

    const text = response.text?.trim();
    if (!text) {
      return NextResponse.json(
        { error: "Gemini returned an empty rescue response." },
        { status: 502 },
      );
    }

    const validated = RescuePayloadSchema.safeParse(JSON.parse(text));
    if (!validated.success) {
      return NextResponse.json(
        { error: "Rescue response failed schema validation." },
        { status: 502 },
      );
    }

    return NextResponse.json({ rescue: validated.data });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to generate AI Rescue.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
