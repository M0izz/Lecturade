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
import { motion } from "framer-motion";
import { AlertTriangle, CheckCircle2, Play, Sparkles } from "lucide-react";
import { MASTERY_META, MASTERY_XP } from "@/lib/mastery";
import type { ConceptNode, LectureEdge, MasteryStatus } from "@/lib/schemas";

export interface ConceptFlowNodeData extends Record<string, unknown> {
  concept: ConceptNode;
  blockedByTitles: string[];
  isVertical: boolean;
  layerIndex: number;
  isSelected: boolean;
  isHighlighted: boolean;
  isDimmed: boolean;
  onPlay: (concept: ConceptNode) => void;
}

export type ConceptFlowNode = Node<ConceptFlowNodeData, "concept">;

const MASTERY_STYLES: Record<
  MasteryStatus,
  {
    label: string;
    badgeClass: string;
    cardClass: string;
    dotClass: string;
  }
> = {
  unplayed: {
    label: "Unplayed",
    badgeClass: "bg-stone-100 text-stone-700 border-stone-200",
    cardClass: "border-stone-200/90 bg-white/90 hover:border-orange-300",
    dotClass: "bg-slate-400",
  },
  red: {
    label: "Blocker",
    badgeClass: "bg-rose-50 text-rose-700 border-rose-200",
    cardClass:
      "border-rose-400 bg-rose-50/95 shadow-[0_8px_28px_-8px_rgba(239,68,68,0.28)] hover:border-rose-500",
    dotClass: "bg-rose-500",
  },
  yellow: {
    label: "Shaky",
    badgeClass: "bg-amber-50 text-amber-800 border-amber-200",
    cardClass:
      "border-amber-300 bg-amber-50/90 shadow-[0_8px_24px_-8px_rgba(245,158,11,0.2)] hover:border-amber-400",
    dotClass: "bg-amber-500",
  },
  green: {
    label: "Mastered",
    badgeClass: "bg-emerald-50 text-emerald-700 border-emerald-200",
    cardClass:
      "border-emerald-300 bg-emerald-50/90 shadow-[0_8px_24px_-8px_rgba(16,185,129,0.2)] hover:border-emerald-400",
    dotClass: "bg-emerald-500",
  },
};

function ConceptCardNode({ data }: NodeProps<ConceptFlowNode>) {
  const {
    concept,
    blockedByTitles,
    isVertical,
    layerIndex,
    isSelected,
    isHighlighted,
    isDimmed,
    onPlay,
  } = data;
  const style = MASTERY_STYLES[concept.masteryStatus];
  const hasBlocker = blockedByTitles.length > 0;
  const earnedXp = MASTERY_XP[concept.masteryStatus];

  return (
    <motion.div
      initial={{ opacity: 0, x: -12 }}
      animate={{ opacity: isDimmed ? 0.45 : 1, x: 0 }}
      transition={{ duration: 0.35, delay: Math.min(layerIndex * 0.1, 0.6) }}
      onClick={() => onPlay(concept)}
      className={`w-[264px] sm:w-[276px] cursor-pointer rounded-2xl border-2 p-4 text-left text-[#111827] backdrop-blur-xl shadow-sm transition duration-150 hover:-translate-y-0.5 hover:shadow-md ${
        style.cardClass
      } ${
        isSelected
          ? "ring-2 ring-[#F97316] ring-offset-2 ring-offset-[#FAF8F5]"
          : isHighlighted
            ? "ring-2 ring-orange-300/80"
            : ""
      }`}
    >
      <Handle
        type="target"
        position={isVertical ? Position.Top : Position.Left}
        className="!h-3 !w-3 !border-2 !border-white !bg-stone-400"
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
            <span className="inline-flex items-center gap-0.5 rounded-full bg-orange-50 border border-orange-200 px-2 py-0.5 font-mono text-[10px] font-bold text-orange-700">
              +{earnedXp} XP
            </span>
          ) : (
            <span className="inline-flex items-center gap-0.5 rounded-full bg-stone-100 px-2 py-0.5 font-mono text-[10px] font-semibold text-stone-500">
              <Sparkles className="h-2.5 w-2.5 text-orange-500" />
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
          className="inline-flex items-center gap-1 rounded-lg bg-[#F97316] px-2.5 py-1 text-xs font-bold text-white shadow-sm transition hover:bg-orange-600"
        >
          {concept.masteryStatus === "green" ? (
            <CheckCircle2 className="h-3 w-3" />
          ) : (
            <Play className="h-3 w-3 fill-current" />
          )}
          <span>{concept.masteryStatus === "green" ? "Replay" : "Play"}</span>
        </button>
      </div>

      <h3 className="mt-2.5 text-base font-bold leading-snug text-[#111827]">
        {concept.title}
      </h3>
      <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-stone-600">
        {concept.summary}
      </p>

      {hasBlocker && (
        <div className="mt-3 flex items-start gap-1.5 rounded-xl border border-rose-200 bg-rose-100/80 px-2.5 py-2 text-[11px] font-semibold text-rose-800">
          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-rose-500" />
          <span>Fix prerequisite: {blockedByTitles[0]} first</span>
        </div>
      )}

      <Handle
        type="source"
        position={isVertical ? Position.Bottom : Position.Right}
        className="!h-3 !w-3 !border-2 !border-white !bg-[#F97316]"
      />
    </motion.div>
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

function getAncestorIds(
  selectedNodeId: string | null | undefined,
  concepts: ConceptNode[],
  edges: LectureEdge[],
): Set<string> {
  const ancestors = new Set<string>();
  if (!selectedNodeId) return ancestors;

  const parentsMap = new Map<string, Set<string>>();
  for (const c of concepts) {
    parentsMap.set(c.id, new Set(c.prerequisiteIds));
  }
  for (const e of edges) {
    if (!parentsMap.has(e.target)) parentsMap.set(e.target, new Set());
    parentsMap.get(e.target)?.add(e.source);
  }

  const queue = [selectedNodeId];
  ancestors.add(selectedNodeId);

  while (queue.length > 0) {
    const curr = queue.shift()!;
    for (const parent of parentsMap.get(curr) ?? []) {
      if (!ancestors.has(parent)) {
        ancestors.add(parent);
        queue.push(parent);
      }
    }
  }
  return ancestors;
}

interface ConceptGraphProps {
  concepts: ConceptNode[];
  edges: LectureEdge[];
  selectedNodeId?: string | null;
  onSelectNode: (concept: ConceptNode) => void;
}

export function ConceptGraph({
  concepts,
  edges,
  selectedNodeId,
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

  const masteryCounts = useMemo(() => {
    return {
      green: concepts.filter((c) => c.masteryStatus === "green").length,
      yellow: concepts.filter((c) => c.masteryStatus === "yellow").length,
      red: concepts.filter((c) => c.masteryStatus === "red").length,
      unplayed: concepts.filter((c) => c.masteryStatus === "unplayed").length,
    };
  }, [concepts]);

  const { flowNodes, flowEdges } = useMemo(() => {
    const conceptById = new Map(concepts.map((c) => [c.id, c]));
    const layers = computeTopologicalLayers(concepts, edges);
    const highlightedSet = getAncestorIds(selectedNodeId, concepts, edges);
    const hasSelection = Boolean(selectedNodeId && highlightedSet.size > 0);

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

        const isSelected = concept.id === selectedNodeId;
        const isHighlighted = hasSelection && highlightedSet.has(concept.id);
        const isDimmed = hasSelection && !isHighlighted;

        positionedNodes.push({
          id: concept.id,
          type: "concept",
          zIndex: isSelected ? 20 : 12,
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
            layerIndex,
            isSelected,
            isHighlighted,
            isDimmed,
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
      const isAncestorEdge =
        hasSelection &&
        highlightedSet.has(edge.source) &&
        highlightedSet.has(edge.target);

      const strokeColor = isRedBlocker
        ? "#ef4444"
        : isAncestorEdge
          ? "#f97316"
          : "#cbd5e1";

      return {
        id: edge.id,
        source: edge.source,
        target: edge.target,
        type: "smoothstep",
        animated: isRedBlocker || isAncestorEdge,
        className: isRedBlocker ? "blocker-edge" : undefined,
        zIndex: isRedBlocker || isAncestorEdge ? 10 : 1,
        style: {
          stroke: strokeColor,
          strokeWidth: isRedBlocker || isAncestorEdge ? 3 : 2,
          opacity: hasSelection && !isAncestorEdge && !isRedBlocker ? 0.35 : 1,
        },
        markerEnd: {
          type: MarkerType.ArrowClosed,
          color: strokeColor,
          width: 18,
          height: 18,
        },
      };
    });

    return { flowNodes: positionedNodes, flowEdges: styledEdges };
  }, [concepts, edges, isMobile, selectedNodeId, onSelectNode]);

  return (
    <div
      className="relative h-full min-h-[440px] sm:min-h-[540px] w-full rounded-2xl border border-stone-200/80 bg-white/60 backdrop-blur-xl shadow-sm overflow-hidden"
      style={{ width: "100%", height: "100%", minHeight: "440px" }}
    >
      {/* Floating Bottom-Center Mastery Pill */}
      {concepts.length > 0 && (
        <div className="pointer-events-none absolute bottom-3 left-1/2 -translate-x-1/2 z-10">
          <div className="flex items-center gap-3 rounded-full border border-stone-200/90 bg-white/90 px-4 py-1.5 shadow-sm backdrop-blur-md">
            {(
              [
                { key: "green", count: masteryCounts.green },
                { key: "yellow", count: masteryCounts.yellow },
                { key: "red", count: masteryCounts.red },
                { key: "unplayed", count: masteryCounts.unplayed },
              ] as const
            ).map(({ key, count }) => (
              <div
                key={key}
                className="flex items-center gap-1.5"
                title={MASTERY_META[key].label}
              >
                <span
                  className="h-2.5 w-2.5 rounded-full"
                  style={{ backgroundColor: MASTERY_META[key].dotColor }}
                />
                <span className="font-mono text-xs font-semibold text-stone-700">
                  {count}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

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
          <Background color="#d6d3d1" gap={24} size={1.5} />
          <Controls
            showInteractive={false}
            className="!bg-white/90 !border-stone-200 !text-stone-700 !shadow-sm [&>button]:!bg-white/90 [&>button]:!border-stone-200 [&>button]:!fill-stone-700 hover:[&>button]:!bg-stone-100"
          />
        </ReactFlow>
      </ReactFlowProvider>
    </div>
  );
}
