import { NextResponse } from "next/server";
import { Type, type ContentListUnion } from "@google/genai";
import { createClient } from "@supabase/supabase-js";
import { YoutubeTranscript } from "youtube-transcript";
import { z } from "zod";
import { generateStructuredJson } from "@/lib/gemini";
import {
  checkRateLimit,
  getClientIp,
  rateLimitErrorResponse,
} from "@/lib/rate-limit";
import { LectureGraphSchema, type LectureGraph } from "@/lib/schemas";

const GenerateRequestSchema = z.object({
  type: z.enum(["youtube", "pdf", "text"]),
  content: z.string().trim().min(1, "Content is required."),
});

const MAX_BODY_BYTES = 7_500_000;
const MAX_SOURCE_CHARS = 25_000;
const MAX_RAW_TEXT_CHARS = 25_000;
const MAX_PDF_BASE64_CHARS = 7_000_000;
const MAX_YOUTUBE_URL_CHARS = 300;
const RATE_LIMIT_MAX = 5;
const RATE_LIMIT_WINDOW_MS = 10 * 60 * 1000;

const GEMINI_GRAPH_RESPONSE_SCHEMA = {
  type: Type.OBJECT,
  required: ["title", "sourceType", "nodes", "edges"],
  properties: {
    title: { type: Type.STRING },
    sourceType: { type: Type.STRING, enum: ["youtube", "pdf", "text"] },
    nodes: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        required: [
          "id",
          "title",
          "summary",
          "prerequisiteIds",
          "masteryStatus",
          "games",
        ],
        properties: {
          id: { type: Type.STRING },
          title: { type: Type.STRING },
          summary: { type: Type.STRING },
          prerequisiteIds: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
          },
          masteryStatus: {
            type: Type.STRING,
            enum: ["unplayed", "red", "yellow", "green"],
          },
          games: {
            type: Type.OBJECT,
            required: ["conceptClash", "mythBuster", "bossFight"],
            properties: {
              conceptClash: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  required: ["term", "definition"],
                  properties: {
                    term: { type: Type.STRING },
                    definition: { type: Type.STRING },
                  },
                },
              },
              mythBuster: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  required: [
                    "statement",
                    "flawedSegment",
                    "explanation",
                    "fixOptions",
                    "correctFixIndex",
                  ],
                  properties: {
                    statement: { type: Type.STRING },
                    flawedSegment: { type: Type.STRING },
                    explanation: { type: Type.STRING },
                    fixOptions: {
                      type: Type.ARRAY,
                      items: { type: Type.STRING },
                    },
                    correctFixIndex: {
                      type: Type.INTEGER,
                    },
                  },
                },
              },
              bossFight: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  required: ["scenario", "question", "options", "correctIndex"],
                  properties: {
                    scenario: { type: Type.STRING },
                    question: { type: Type.STRING },
                    options: {
                      type: Type.ARRAY,
                      items: { type: Type.STRING },
                    },
                    correctIndex: {
                      type: Type.INTEGER,
                    },
                  },
                },
              },
            },
          },
        },
      },
    },
    edges: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        required: ["id", "source", "target"],
        properties: {
          id: { type: Type.STRING },
          source: { type: Type.STRING },
          target: { type: Type.STRING },
        },
      },
    },
  },
};

class ExtractionError extends Error {
  status: number;
  constructor(message: string, status = 422) {
    super(message);
    this.status = status;
  }
}

function normalizeYoutubeUrl(input: string): string {
  if (/^[A-Za-z0-9_-]{11}$/.test(input)) {
    return `https://www.youtube.com/watch?v=${input}`;
  }
  return input;
}

async function tryExtractYoutubeTranscript(urlOrId: string): Promise<string | null> {
  const attempts: Array<() => Promise<{ text: string }[]>> = [
    () => YoutubeTranscript.fetchTranscript(urlOrId, { lang: "en" }),
    () => YoutubeTranscript.fetchTranscript(urlOrId),
  ];

  for (const attempt of attempts) {
    try {
      const segments = await attempt();
      const joined = segments
        .map((s) => s.text.trim())
        .filter(Boolean)
        .join(" ")
        .replace(/\s+/g, " ")
        .trim();
      if (joined) return joined;
    } catch {
      // Try next fallback
    }
  }

  return null;
}

function cleanPdfBase64(base64Input: string): Buffer {
  const cleaned = base64Input
    .replace(/^data:application\/pdf;base64,/i, "")
    .replace(/\s+/g, "");

  if (!cleaned) {
    throw new ExtractionError("PDF payload is empty.", 400);
  }

  let buffer: Buffer;
  try {
    buffer = Buffer.from(cleaned, "base64");
  } catch {
    throw new ExtractionError("Invalid Base64 PDF payload.", 400);
  }

  if (buffer.length < 5 || buffer.subarray(0, 5).toString("ascii") !== "%PDF-") {
    throw new ExtractionError(
      "Uploaded data is not a valid PDF document.",
      400,
    );
  }

  return buffer;
}

async function tryExtractPdfText(buffer: Buffer): Promise<string | null> {
  try {
    // Dynamic import avoids crashing serverless cold-start when pdfjs-dist is unused
    const { PDFParse } = await import("pdf-parse");
    const parser = new PDFParse({ data: new Uint8Array(buffer) });
    try {
      const result = await parser.getText();
      const extracted = result.text.replace(/\s+/g, " ").trim();
      return extracted || null;
    } finally {
      await parser.destroy().catch(() => undefined);
    }
  } catch {
    return null;
  }
}

function buildGeminiInstructions(sourceType: "youtube" | "pdf" | "text"): string {
  return `You are an expert instructional designer building a Concept Dependency Graph and 3 arcade mini-games per concept for a live classroom learning app called Lecturade.

Analyze the provided lecture content and return ONLY valid JSON matching the requested schema (in English).

Requirements:
1. Create between 6 and 8 connected concept nodes ("nodes") ordered from foundational concepts to advanced concepts.
2. Every node must have:
   - "id": short kebab-case unique ID (e.g., "concept-1", "backprop")
   - "title": concise concept title (2-5 words)
   - "summary": crisp 1-2 sentence explanation for students
   - "prerequisiteIds": array of parent node IDs that must be understood first (empty [] for root concepts; must form a valid DAG with no cycles)
   - "masteryStatus": always "unplayed"
   - "games":
     - "conceptClash": EXACTLY 4 distinct { "term", "definition" } pairs (short, crisp definitions <= 14 words)
     - "mythBuster": EXACTLY 3 misconception challenges { "statement", "flawedSegment", "explanation", "fixOptions": [3 strings], "correctFixIndex": 0|1|2 }. IMPORTANT: "flawedSegment" MUST appear verbatim as an exact substring inside "statement".
     - "bossFight": EXACTLY 3 applied scenario MCQs { "scenario", "question", "options": [4 strings], "correctIndex": 0|1|2|3 }
3. "edges": create one edge { "id": "e-<source>-<target>", "source": "<prereqId>", "target": "<nodeId>" } for every prerequisite relationship so the graph matches prerequisiteIds.
4. Set "sourceType" to "${sourceType}" and "title" to a clear lecture title.`;
}

function clampIndex(value: unknown, max: number): unknown {
  if (typeof value !== "number" || !Number.isFinite(value)) return value;
  const rounded = Math.trunc(value);
  return Math.max(0, Math.min(max, rounded));
}

function sanitizeRawGraphCounts(raw: unknown): unknown {
  if (!raw || typeof raw !== "object") return raw;
  const obj = raw as Record<string, unknown>;
  if (!Array.isArray(obj.nodes)) return raw;

  return {
    ...obj,
    nodes: obj.nodes.slice(0, 8).map((node) => {
      if (!node || typeof node !== "object") return node;
      const n = node as Record<string, unknown>;
      const games = n.games as Record<string, unknown> | undefined;
      if (!games || typeof games !== "object") return node;

      return {
        ...n,
        games: {
          conceptClash: Array.isArray(games.conceptClash)
            ? games.conceptClash.slice(0, 4)
            : games.conceptClash,
          mythBuster: Array.isArray(games.mythBuster)
            ? games.mythBuster.slice(0, 3).map((item) => {
                if (!item || typeof item !== "object") return item;
                const m = item as Record<string, unknown>;
                return {
                  ...m,
                  fixOptions: Array.isArray(m.fixOptions)
                    ? m.fixOptions.slice(0, 3)
                    : m.fixOptions,
                  correctFixIndex: clampIndex(m.correctFixIndex, 2),
                };
              })
            : games.mythBuster,
          bossFight: Array.isArray(games.bossFight)
            ? games.bossFight.slice(0, 3).map((item) => {
                if (!item || typeof item !== "object") return item;
                const b = item as Record<string, unknown>;
                return {
                  ...b,
                  options: Array.isArray(b.options)
                    ? b.options.slice(0, 4)
                    : b.options,
                  correctIndex: clampIndex(b.correctIndex, 3),
                };
              })
            : games.bossFight,
        },
      };
    }),
  };
}

function normalizeGraph(
  raw: LectureGraph,
  sourceType: "youtube" | "pdf" | "text",
): LectureGraph {
  const validNodeIds = new Set(raw.nodes.map((n) => n.id));
  const nodes = raw.nodes.map((node) => ({
    ...node,
    prerequisiteIds: node.prerequisiteIds.filter(
      (id) => id !== node.id && validNodeIds.has(id),
    ),
    masteryStatus: "unplayed" as const,
  }));

  const edgeMap = new Map<string, { id: string; source: string; target: string }>();
  for (const node of nodes) {
    for (const prereqId of node.prerequisiteIds) {
      const edgeId = `e-${prereqId}-${node.id}`;
      edgeMap.set(edgeId, {
        id: edgeId,
        source: prereqId,
        target: node.id,
      });
    }
  }

  return LectureGraphSchema.parse({
    title: raw.title,
    sourceType,
    nodes,
    edges: Array.from(edgeMap.values()),
  });
}

export async function POST(request: Request) {
  try {
    const ip = getClientIp(request);
    const limit = checkRateLimit({
      key: `generate:${ip}`,
      maxRequests: RATE_LIMIT_MAX,
      windowMs: RATE_LIMIT_WINDOW_MS,
    });
    if (!limit.allowed) {
      return rateLimitErrorResponse(limit.retryAfterSeconds);
    }

    const contentLengthHeader = request.headers.get("content-length");
    if (contentLengthHeader) {
      const bytes = Number(contentLengthHeader);
      if (Number.isFinite(bytes) && bytes > MAX_BODY_BYTES) {
        return NextResponse.json(
          { error: "Request payload exceeds the 5 MB limit." },
          { status: 413 },
        );
      }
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

    const parsedBody = GenerateRequestSchema.safeParse(body);
    if (!parsedBody.success) {
      return NextResponse.json(
        {
          error:
            parsedBody.error.issues[0]?.message ??
            "Invalid request payload. Expected { type, content }.",
        },
        { status: 400 },
      );
    }

    const geminiApiKey = process.env.GEMINI_API_KEY?.trim();
    if (!geminiApiKey) {
      return NextResponse.json(
        { error: "Server configuration error: GEMINI_API_KEY is not set." },
        { status: 500 },
      );
    }

    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
    const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim();
    if (!supabaseUrl || !supabaseAnonKey) {
      return NextResponse.json(
        {
          error:
            "Server configuration error: NEXT_PUBLIC_SUPABASE_URL or NEXT_PUBLIC_SUPABASE_ANON_KEY is not set.",
        },
        { status: 500 },
      );
    }

    const { type, content } = parsedBody.data;
    const instructions = buildGeminiInstructions(type);
    let geminiContents: ContentListUnion;
    let usedYoutubeFileFallback = false;

    if (type === "youtube") {
      if (content.length > MAX_YOUTUBE_URL_CHARS) {
        return NextResponse.json(
          { error: "YouTube URL must be under 300 characters." },
          { status: 400 },
        );
      }
      const isYoutubeOrId =
        /^(https?:\/\/)?(www\.|m\.)?(youtube\.com|youtu\.be)\//i.test(content) ||
        /^[A-Za-z0-9_-]{11}$/.test(content);
      if (!isYoutubeOrId) {
        return NextResponse.json(
          { error: "Please enter a valid YouTube video URL." },
          { status: 400 },
        );
      }

      const transcript = await tryExtractYoutubeTranscript(content);
      if (transcript) {
        geminiContents = `${instructions}\n\nLecture Content:\n"""\n${transcript.slice(0, MAX_SOURCE_CHARS)}\n"""`;
      } else {
        // Fallback: ask Gemini directly via native YouTube fileUri when scraping is blocked
        usedYoutubeFileFallback = true;
        const canonicalUrl = normalizeYoutubeUrl(content);
        geminiContents = [
          { fileData: { fileUri: canonicalUrl } },
          { text: instructions },
        ];
      }
    } else if (type === "pdf") {
      if (content.length > MAX_PDF_BASE64_CHARS) {
        return NextResponse.json(
          { error: "PDF file exceeds the 5 MB maximum upload cap." },
          { status: 413 },
        );
      }

      const pdfBuffer = cleanPdfBase64(content);
      const extractedText = await tryExtractPdfText(pdfBuffer);
      if (extractedText) {
        geminiContents = `${instructions}\n\nLecture Content:\n"""\n${extractedText.slice(0, MAX_SOURCE_CHARS)}\n"""`;
      } else {
        // Fallback: Gemini native PDF understanding (handles serverless & scanned PDFs)
        geminiContents = [
          {
            inlineData: {
              mimeType: "application/pdf",
              data: pdfBuffer.toString("base64"),
            },
          },
          { text: instructions },
        ];
      }
    } else {
      if (content.length < 30) {
        return NextResponse.json(
          {
            error:
              "Please provide at least 30 characters of lecture notes to generate a concept graph.",
          },
          { status: 400 },
        );
      }
      if (content.length > MAX_RAW_TEXT_CHARS) {
        return NextResponse.json(
          {
            error: `Lecture notes exceed the ${MAX_RAW_TEXT_CHARS.toLocaleString()} character cap.`,
          },
          { status: 413 },
        );
      }
      geminiContents = `${instructions}\n\nLecture Content:\n"""\n${content.slice(0, MAX_SOURCE_CHARS)}\n"""`;
    }

    let rawText: string;
    try {
      rawText = await generateStructuredJson(geminiApiKey, geminiContents, {
        responseSchema: GEMINI_GRAPH_RESPONSE_SCHEMA,
        temperature: 0.3,
      });
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error);
      if (
        usedYoutubeFileFallback &&
        !msg.includes("schema") &&
        (msg.includes("400") ||
          msg.includes("403") ||
          msg.includes("404") ||
          msg.includes("Unable"))
      ) {
        return NextResponse.json(
          {
            error:
              "Could not read this YouTube video (captions disabled or private video). Try another video or paste raw notes.",
          },
          { status: 422 },
        );
      }
      throw error;
    }

    let rawJson: unknown;
    try {
      rawJson = JSON.parse(rawText);
    } catch {
      return NextResponse.json(
        { error: "Gemini returned malformed JSON. Please try again." },
        { status: 502 },
      );
    }

    const validated = LectureGraphSchema.safeParse(
      sanitizeRawGraphCounts(rawJson),
    );
    if (!validated.success) {
      return NextResponse.json(
        {
          error: "Generated lecture graph failed schema validation.",
          details: validated.error.issues.slice(0, 5),
        },
        { status: 502 },
      );
    }

    const graph = normalizeGraph(validated.data, type);
    const supabase = createClient(supabaseUrl, supabaseAnonKey);

    const { data, error: dbError } = await supabase
      .from("lectures")
      .insert({
        title: graph.title,
        graph_json: graph,
      })
      .select("id")
      .single();

    if (dbError || !data?.id) {
      return NextResponse.json(
        {
          error: `Failed to save lecture to Supabase: ${
            dbError?.message ?? "Unknown database error."
          }`,
        },
        { status: 500 },
      );
    }

    return NextResponse.json({ id: data.id, graph });
  } catch (error) {
    if (error instanceof ExtractionError) {
      return NextResponse.json(
        { error: error.message },
        { status: error.status },
      );
    }

    const message =
      error instanceof Error ? error.message : "Unexpected server error.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
