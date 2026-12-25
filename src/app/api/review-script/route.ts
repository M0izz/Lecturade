import { NextResponse } from "next/server";
import { GoogleGenAI, Type } from "@google/genai";
import { z } from "zod";
import {
  checkRateLimit,
  getClientIp,
  rateLimitErrorResponse,
} from "@/lib/rate-limit";
import { ReviewScriptSchema } from "@/lib/schemas";

const ReviewScriptRequestSchema = z.object({
  lectureTitle: z.string().trim().min(1).max(160),
  conceptTitle: z.string().trim().min(1).max(120),
  conceptSummary: z.string().trim().max(600).optional().default(""),
  mythExamples: z.array(z.string().max(300)).max(3).optional().default([]),
  redCount: z.number().int().min(0).max(500),
  yellowCount: z.number().int().min(0).max(500).optional().default(0),
  totalStudents: z.number().int().min(0).max(500).optional().default(0),
});

const REVIEW_SCRIPT_RESPONSE_SCHEMA = {
  type: Type.OBJECT,
  required: ["hook", "analogy", "boardSteps", "coldCallQuestion", "answerKey"],
  properties: {
    hook: { type: Type.STRING },
    analogy: { type: Type.STRING },
    boardSteps: {
      type: Type.ARRAY,
      minItems: 3,
      maxItems: 3,
      items: { type: Type.STRING },
    },
    coldCallQuestion: { type: Type.STRING },
    answerKey: { type: Type.STRING },
  },
};

export async function POST(request: Request) {
  try {
    const ip = getClientIp(request);
    const limit = checkRateLimit({
      key: `review:${ip}`,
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

    const parsed = ReviewScriptRequestSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid review script request payload." },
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

    const {
      lectureTitle,
      conceptTitle,
      conceptSummary,
      mythExamples,
      redCount,
      yellowCount,
      totalStudents,
    } = parsed.data;

    const ai = new GoogleGenAI({ apiKey });
    const prompt = `You are an expert pedagogy coach writing a crisp 5-minute whiteboard intervention script for an instructor mid-lecture.

Context:
- Lecture: "${lectureTitle}"
- Bottleneck Concept: "${conceptTitle}"
- Summary: "${conceptSummary || conceptTitle}"
- Live Classroom Snapshot: ${redCount} Red (blocked), ${yellowCount} Yellow (shaky) out of ${Math.max(1, totalStudents)} students.
${
  mythExamples.length > 0
    ? `- Common Misconceptions Observed:\n${mythExamples.map((m) => `  • ${m}`).join("\n")}`
    : ""
}

Return ONLY valid JSON for a 5-minute board review:
1. "hook": 1-2 spoken sentences (0:00–0:45) naming the exact misconception without shaming students.
2. "analogy": 2 plain-English sentences (0:45–1:45) giving an intuitive mental model.
3. "boardSteps": EXACTLY 3 concrete steps (1:45–3:45) telling the teacher what to draw/write on the board.
4. "coldCallQuestion": 1 fast verbal check question (3:45–5:00) to verify the room is unstuck.
5. "answerKey": concise target answer the teacher should listen for.`;

    const response = await ai.models.generateContent({
      model: "gemini-2.5-flash",
      contents: prompt,
      config: {
        responseMimeType: "application/json",
        responseSchema: REVIEW_SCRIPT_RESPONSE_SCHEMA,
        temperature: 0.35,
      },
    });

    const text = response.text?.trim();
    if (!text) {
      return NextResponse.json(
        { error: "Gemini returned an empty review script." },
        { status: 502 },
      );
    }

    const validated = ReviewScriptSchema.safeParse(JSON.parse(text));
    if (!validated.success) {
      return NextResponse.json(
        { error: "Generated review script failed schema validation." },
        { status: 502 },
      );
    }

    return NextResponse.json({ script: validated.data });
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message
        : "Failed to generate teacher review script.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
