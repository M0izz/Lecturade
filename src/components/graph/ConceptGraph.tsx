"use client";

import { useEffect, useMemo, useState } from "react";
import {
  ReactFlow,
  ReactFlowProvider,
  Background,
  Controls,
  Handle,
  MarkerType,
  Position,
  type Edge,
  type Node,
  type NodeProps,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import { AlertTriangle, CheckCircle2, Play, Sparkles } from "lucide-react";
import { MASTERY_XP } from "@/lib/mastery";
import type { ConceptNode, LectureEdge, MasteryStatus } from "@/lib/schemas";

export interface ConceptFlowNodeData extends Record<string, unknown> {
  concept: ConceptNode;
  blockedByTitles: string[];
  isVertical: boolean;
  onPlay: (concept: ConceptNode) => void;
}

export type ConceptFlowNode = Node<ConceptFlowNodeData, "concept">;

const MASTERY_STYLES: Record<
  MasteryStatus,
  {
    label: string;
    badgeClass: string;
    cardBorderClass: string;
    dotClass: string;
  }
> = {
  unplayed: {
    label: "Unplayed",
    badgeClass: "bg-slate-800 text-slate-200 border-slate-600",
    cardBorderClass: "border-slate-700 hover:border-indigo-400",
    dotClass: "bg-slate-400",
  },
  red: {
    label: "Blocker",
    badgeClass: "bg-rose-950 text-rose-200 border-rose-500/70",
    cardBorderClass:
      "border-rose-500 shadow-[0_0_26px_rgba(239,68,68,0.3)] hover:border-rose-400",
    dotClass: "bg-rose-500",
  },
  yellow: {
    label: "Shaky",
    badgeClass: "bg-amber-950 text-amber-200 border-amber-500/70",
    cardBorderClass:
      "border-amber-500/80 shadow-[0_0_18px_rgba(245,158,11,0.2)] hover:border-amber-400",
    dotClass: "bg-amber-400",
  },
  green: {
    label: "Mastered",
    badgeClass: "bg-emerald-950 text-emerald-200 border-emerald-500/70",
    cardBorderClass:
      "border-emerald-500/80 shadow-[0_0_22px_rgba(16,185,129,0.25)] hover:border-emerald-400",
    dotClass: "bg-emerald-400",
  },
};

function ConceptCardNode({ data }: NodeProps<ConceptFlowNode>) {
  const { concept, blockedByTitles, isVertical, onPlay } = data;
  const style = MASTERY_STYLES[concept.masteryStatus];
  const hasBlocker = blockedByTitles.length > 0;
  const earnedXp = MASTERY_XP[concept.masteryStatus];

  return (
    <div
      onClick={() => onPlay(concept)}
      className={`w-[264px] sm:w-[276px] cursor-pointer rounded-2xl border-2 bg-slate-900 p-4 text-left text-slate-50 shadow-xl transition duration-150 hover:-translate-y-0.5 ${style.cardBorderClass}`}
    >
      <Handle
        type="target"
        position={isVertical ? Position.Top : Position.Left}
        className="!h-3 !w-3 !border-2 !border-slate-950 !bg-slate-400"
      />

      <div className="flex items-start justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <span
            className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider ${style.badgeClass}`}
          >
            <span className={`h-2 w-2 rounded-full ${style.dotClass}`} />
            {style.label}
          </span>

          {earnedXp > 0 ? (
            <span className="inline-flex items-center gap-0.5 rounded-full bg-indigo-500/15 border border-indigo-400/30 px-2 py-0.5 text-[10px] font-bold text-indigo-200">
              +{earnedXp} XP
            </span>
          ) : (
            <span className="inline-flex items-center gap-0.5 rounded-full bg-slate-800 px-2 py-0.5 text-[10px] font-semibold text-slate-400">
              <Sparkles className="h-2.5 w-2.5" />
              100 XP
            </span>
          )}
        </div>

        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onPlay(concept);
          }}
          className="inline-flex items-center gap-1 rounded-lg bg-indigo-500 px-2.5 py-1 text-xs font-bold text-white shadow transition hover:bg-indigo-400"
        >
          {concept.masteryStatus === "green" ? (
            <CheckCircle2 className="h-3 w-3" />
          ) : (
            <Play className="h-3 w-3 fill-current" />
          )}
          <span>{concept.masteryStatus === "green" ? "Replay" : "Play"}</span>
        </button>
      </div>

      <h3 className="mt-2.5 text-base font-bold leading-snug text-white">
        {concept.title}
      </h3>
      <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-slate-300">
        {concept.summary}
      </p>

      {hasBlocker && (
        <div className="mt-3 flex items-start gap-1.5 rounded-xl border border-rose-500/60 bg-rose-950/80 px-2.5 py-2 text-[11px] font-semibold text-rose-100">
          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-rose-400" />
          <span>Fix prerequisite: {blockedByTitles[0]} first</span>
        </div>
      )}

      <Handle
        type="source"
        position={isVertical ? Position.Bottom : Position.Right}
        className="!h-3 !w-3 !border-2 !border-slate-950 !bg-indigo-400"
      />
    </div>
  );
}

const NODE_TYPES = {
  concept: ConceptCardNode,
};

function computeTopologicalLayers(
  concepts: ConceptNode[],
  edges: LectureEdge[],
): Map<string, number> {
  const nodeIds = new Set(concepts.map((c) => c.id));
  const prereqsMap = new Map<string, Set<string>>();

  for (const c of concepts) {
    prereqsMap.set(
      c.id,
      new Set(c.prerequisiteIds.filter((id) => id !== c.id && nodeIds.has(id))),
    );
  }

  for (const edge of edges) {
    if (
      edge.source !== edge.target &&
      nodeIds.has(edge.source) &&
      nodeIds.has(edge.target)
    ) {
      prereqsMap.get(edge.target)?.add(edge.source);
    }
  }

  const layers = new Map<string, number>();
  const visiting = new Set<string>();

  function getLayer(id: string): number {
    const cached = layers.get(id);
    if (cached !== undefined) return cached;
    if (visiting.has(id)) return 0;

    visiting.add(id);
    const prereqs = Array.from(prereqsMap.get(id) ?? []);
    let maxParentLayer = -1;
    for (const parentId of prereqs) {
      maxParentLayer = Math.max(maxParentLayer, getLayer(parentId));
    }
    visiting.delete(id);

    const layer = maxParentLayer + 1;
    layers.set(id, layer);
    return layer;
  }

  for (const c of concepts) {
    getLayer(c.id);
  }

  return layers;
}

interface ConceptGraphProps {
  concepts: ConceptNode[];
  edges: LectureEdge[];
  onSelectNode: (concept: ConceptNode) => void;
}

export function ConceptGraph({
  concepts,
  edges,
  onSelectNode,
}: ConceptGraphProps) {
  const [isMobile, setIsMobile] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const mq = window.matchMedia("(max-width: 639px)");
    const update = () => setIsMobile(mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);

  const { flowNodes, flowEdges } = useMemo(() => {
    const conceptById = new Map(concepts.map((c) => [c.id, c]));
    const layers = computeTopologicalLayers(concepts, edges);

    const grouped = new Map<number, ConceptNode[]>();
    for (const concept of concepts) {
      const layer = layers.get(concept.id) ?? 0;
      const list = grouped.get(layer) ?? [];
      list.push(concept);
      grouped.set(layer, list);
    }

    const X_SPACING_DESKTOP = 365;
    const Y_SPACING_DESKTOP = 240;
    const X_SPACING_MOBILE = 295;
    const Y_SPACING_MOBILE = 230;

    const positionedNodes: ConceptFlowNode[] = [];
    const sortedLayerKeys = Array.from(grouped.keys()).sort((a, b) => a - b);

    for (const layerIndex of sortedLayerKeys) {
      const layerConcepts = grouped.get(layerIndex) ?? [];
      const count = layerConcepts.length;
      layerConcepts.forEach((concept, idx) => {
        const offset = idx - (count - 1) / 2;
        const blockedByTitles = concept.prerequisiteIds
          .map((pid) => conceptById.get(pid))
          .filter(
            (parent): parent is ConceptNode =>
              Boolean(parent) && parent?.masteryStatus === "red",
          )
          .map((parent) => parent.title);

        positionedNodes.push({
          id: concept.id,
          type: "concept",
          position: isMobile
            ? {
                x: offset * X_SPACING_MOBILE,
                y: layerIndex * Y_SPACING_MOBILE,
              }
            : {
                x: layerIndex * X_SPACING_DESKTOP,
                y: offset * Y_SPACING_DESKTOP,
              },
          data: {
            concept,
            blockedByTitles,
            isVertical: isMobile,
            onPlay: onSelectNode,
          },
        });
      });
    }

    const edgeById = new Map<string, LectureEdge>();
    for (const e of edges) {
      if (conceptById.has(e.source) && conceptById.has(e.target)) {
        edgeById.set(e.id, e);
      }
    }
    for (const c of concepts) {
      for (const pid of c.prerequisiteIds) {
        if (conceptById.has(pid)) {
          const fallbackId = `e-${pid}-${c.id}`;
          const exists = Array.from(edgeById.values()).some(
            (e) => e.source === pid && e.target === c.id,
          );
          if (!exists) {
            edgeById.set(fallbackId, {
              id: fallbackId,
              source: pid,
              target: c.id,
            });
          }
        }
      }
    }

    const styledEdges: Edge[] = Array.from(edgeById.values()).map((edge) => {
      const sourceConcept = conceptById.get(edge.source);
      const isRedBlocker = sourceConcept?.masteryStatus === "red";

      return {
        id: edge.id,
        source: edge.source,
        target: edge.target,
        type: "smoothstep",
        animated: isRedBlocker,
        className: isRedBlocker ? "blocker-edge" : undefined,
        zIndex: isRedBlocker ? 10 : 1,
        style: isRedBlocker
          ? { stroke: "#ef4444", strokeWidth: 3 }
          : { stroke: "#64748b", strokeWidth: 2 },
        markerEnd: {
          type: MarkerType.ArrowClosed,
          color: isRedBlocker ? "#ef4444" : "#64748b",
          width: 18,
          height: 18,
        },
      };
    });

    return { flowNodes: positionedNodes, flowEdges: styledEdges };
  }, [concepts, edges, isMobile, onSelectNode]);

  return (
    <div
      className="relative h-full min-h-[440px] sm:min-h-[560px] w-full rounded-2xl border border-slate-800 bg-slate-950 overflow-hidden"
      style={{ width: "100%", height: "100%", minHeight: "440px" }}
    >
      <div className="pointer-events-none absolute top-3 left-3 z-10 hidden sm:flex items-center gap-2 rounded-xl border border-slate-800/90 bg-slate-900/90 px-3 py-1.5 text-[11px] font-semibold text-slate-300 backdrop-blur">
        <span className="inline-flex items-center gap-1">
          <span className="h-2 w-2 rounded-full bg-slate-400" /> Unplayed
        </span>
        <span className="inline-flex items-center gap-1 text-rose-300">
          <span className="h-2 w-2 rounded-full bg-rose-500" /> Blocker
        </span>
        <span className="inline-flex items-center gap-1 text-amber-300">
          <span className="h-2 w-2 rounded-full bg-amber-400" /> Shaky
        </span>
        <span className="inline-flex items-center gap-1 text-emerald-300">
          <span className="h-2 w-2 rounded-full bg-emerald-400" /> Mastered
        </span>
      </div>

      <ReactFlowProvider>
        <ReactFlow
          key={isMobile ? "vertical-dag" : "horizontal-dag"}
          style={{ width: "100%", height: "100%" }}
          nodes={flowNodes}
          edges={flowEdges}
          nodeTypes={NODE_TYPES}
          onNodeClick={(_, node) => onSelectNode(node.data.concept)}
          nodesDraggable={false}
          nodesConnectable={false}
          elementsSelectable={true}
          fitView
          fitViewOptions={{ padding: isMobile ? 0.14 : 0.18 }}
          minZoom={0.15}
          maxZoom={1.5}
        >
          <Background color="#1e293b" gap={24} size={1.5} />
          <Controls
            showInteractive={false}
            className="!bg-slate-900 !border-slate-700 !text-slate-100 [&>button]:!bg-slate-900 [&>button]:!border-slate-700 [&>button]:!fill-slate-100 hover:[&>button]:!bg-slate-800"
          />
        </ReactFlow>
      </ReactFlowProvider>
    </div>
  );
}
