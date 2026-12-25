import { z } from "zod";

export const ConceptClashItemSchema = z.object({
  term: z.string().min(1),
  definition: z.string().min(1),
});

export const MythBusterItemSchema = z.object({
  statement: z.string().min(1),
  flawedSegment: z.string().min(1),
  explanation: z.string().min(1),
  fixOptions: z.tuple([z.string().min(1), z.string().min(1), z.string().min(1)]),
  correctFixIndex: z.union([z.literal(0), z.literal(1), z.literal(2)]),
});

export const BossFightItemSchema = z.object({
  scenario: z.string().min(1),
  question: z.string().min(1),
  options: z.tuple([
    z.string().min(1),
    z.string().min(1),
    z.string().min(1),
    z.string().min(1),
  ]),
  correctIndex: z.union([
    z.literal(0),
    z.literal(1),
    z.literal(2),
    z.literal(3),
  ]),
});

export const GamePayloadSchema = z.object({
  conceptClash: z.array(ConceptClashItemSchema).length(4),
  mythBuster: z.array(MythBusterItemSchema).length(3),
  bossFight: z.array(BossFightItemSchema).length(3),
});

export const MasteryStatusSchema = z.enum([
  "unplayed",
  "red",
  "yellow",
  "green",
]);

export const ConceptNodeSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(1),
  summary: z.string().min(1),
  prerequisiteIds: z.array(z.string().min(1)),
  masteryStatus: MasteryStatusSchema,
  games: GamePayloadSchema,
});

export const LectureEdgeSchema = z.object({
  id: z.string().min(1),
  source: z.string().min(1),
  target: z.string().min(1),
});

export const LectureSourceTypeSchema = z.enum(["youtube", "pdf", "text"]);

export const LectureGraphSchema = z.object({
  title: z.string().min(1),
  sourceType: LectureSourceTypeSchema,
  nodes: z.array(ConceptNodeSchema).min(1),
  edges: z.array(LectureEdgeSchema),
});

export const RoomScoreBroadcastSchema = z.object({
  studentId: z.string().min(1),
  studentName: z.string().min(1),
  nodeId: z.string().min(1),
  score: z.number().min(0).max(100),
  status: MasteryStatusSchema,
  timestamp: z.number(),
});

export const RescuePayloadSchema = z.object({
  analogy: z.string().min(1),
  checkQuestion: z.string().min(1),
  options: z.tuple([z.string().min(1), z.string().min(1), z.string().min(1)]),
  correctIndex: z.union([z.literal(0), z.literal(1), z.literal(2)]),
  takeaway: z.string().min(1),
});

export const ReviewScriptSchema = z.object({
  hook: z.string().min(1),
  analogy: z.string().min(1),
  boardSteps: z.tuple([z.string().min(1), z.string().min(1), z.string().min(1)]),
  coldCallQuestion: z.string().min(1),
  answerKey: z.string().min(1),
});

export type ConceptClashItem = z.infer<typeof ConceptClashItemSchema>;
export type MythBusterItem = z.infer<typeof MythBusterItemSchema>;
export type BossFightItem = z.infer<typeof BossFightItemSchema>;
export type GamePayload = z.infer<typeof GamePayloadSchema>;
export type MasteryStatus = z.infer<typeof MasteryStatusSchema>;
export type ConceptNode = z.infer<typeof ConceptNodeSchema>;
export type LectureEdge = z.infer<typeof LectureEdgeSchema>;
export type LectureSourceType = z.infer<typeof LectureSourceTypeSchema>;
export type LectureGraph = z.infer<typeof LectureGraphSchema>;
export type RoomScoreBroadcast = z.infer<typeof RoomScoreBroadcastSchema>;
export type RescuePayload = z.infer<typeof RescuePayloadSchema>;
export type ReviewScript = z.infer<typeof ReviewScriptSchema>;
