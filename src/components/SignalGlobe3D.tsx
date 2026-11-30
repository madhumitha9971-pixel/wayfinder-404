"use client";

import React, { useEffect, useRef, useState } from "react";
import { Compass, Minus, Plus, RotateCcw, ShieldCheck } from "lucide-react";

export type NodeKey =
  | "target"
  | "parent"
  | "candidate"
  | "redirect"
  | "archive";

export interface GlobeNodeInfo {
  id: NodeKey;
  label: string;
  tag: string;
  evidenceTitle: string;
  evidenceDetail: string;
  confidence?: number;
  status: "broken" | "recovered" | "archive" | "neutral";
}

interface Vec3 {
  x: number;
  y: number;
  z: number;
}

interface ProjectedHit {
  id: NodeKey;
  x: number;
  y: number;
  z: number;
}

const BASE_NODE_COORDS: Record<NodeKey, Vec3> = {
  target: { x: -0.22, y: 0.34, z: 0.91 },
  parent: { x: -0.78, y: 0.56, z: 0.28 },
  candidate: { x: 0.68, y: 0.28, z: 0.68 },
  redirect: { x: 0.54, y: -0.62, z: 0.57 },
  archive: { x: -0.58, y: -0.54, z: 0.61 },
};

const STATUS_PALETTE: Record<
  GlobeNodeInfo["status"],
  { core: string; ring: string; glow: string; pill: string; badge: string }
> = {
  broken: {
    core: "#fb7185",
    ring: "rgba(251, 113, 133, 0.6)",
    glow: "rgba(251, 113, 133, 0.32)",
    pill: "border-rose-500/40 bg-rose-500/15 text-rose-200",
    badge: "bg-rose-500/20 text-rose-300 border-rose-500/40",
  },
  recovered: {
    core: "#34d399",
    ring: "rgba(52, 211, 153, 0.65)",
    glow: "rgba(52, 211, 153, 0.35)",
    pill: "border-emerald-500/40 bg-emerald-500/15 text-emerald-200",
    badge: "bg-emerald-500/20 text-emerald-300 border-emerald-500/40",
  },
  archive: {
    core: "#fbbf24",
    ring: "rgba(251, 191, 36, 0.6)",
    glow: "rgba(251, 191, 36, 0.3)",
    pill: "border-amber-500/40 bg-amber-500/15 text-amber-200",
    badge: "bg-amber-500/20 text-amber-300 border-amber-500/40",
  },
  neutral: {
    core: "#38bdf8",
    ring: "rgba(56, 189, 248, 0.5)",
    glow: "rgba(56, 189, 248, 0.25)",
    pill: "border-slate-600/60 bg-slate-800/75 text-slate-200",
    badge: "bg-cyan-500/15 text-cyan-300 border-cyan-500/40",
  },
};

function rotatePoint(p: Vec3, yaw: number, pitch: number): Vec3 {
  const cosY = Math.cos(yaw);
  const sinY = Math.sin(yaw);
  const x1 = p.x * cosY - p.z * sinY;
  const z1 = p.x * sinY + p.z * cosY;

  const cosP = Math.cos(pitch);
  const sinP = Math.sin(pitch);
  const y2 = p.y * cosP - z1 * sinP;
  const z2 = p.y * sinP + z1 * cosP;

  return { x: x1, y: y2, z: z2 };
}

function buildSphereDots(count: number): Vec3[] {
  const pts: Vec3[] = [];
  const goldenRatio = (1 + Math.sqrt(5)) / 2;
  for (let i = 0; i < count; i++) {
    const theta = (2 * Math.PI * i) / goldenRatio;
    const phi = Math.acos(1 - (2 * (i + 0.5)) / count);
    pts.push({
      x: Math.cos(theta) * Math.sin(phi),
      y: Math.cos(phi),
      z: Math.sin(theta) * Math.sin(phi),
    });
  }
  return pts;
}

const SURFACE_DOTS = buildSphereDots(240);

export default function SignalGlobe3D({
  nodes,
  selectedNode,
  onSelectNode,
  investigating,
  isRecovered = false,
}: {
  nodes: GlobeNodeInfo[];
  selectedNode: NodeKey;
  onSelectNode: (id: NodeKey) => void;
  investigating: boolean;
  isRecovered?: boolean;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const rotationRef = useRef<{ yaw: number; pitch: number }>({
    yaw: 0.06,
    pitch: 0.12,
  });
  const zoomRef = useRef<number>(1.0);
  const [zoomDisplay, setZoomDisplay] = useState<number>(100);
  const [hoveredNode, setHoveredNode] = useState<NodeKey | null>(null);

  const isDraggingRef = useRef<boolean>(false);
  const lastPointerRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const dragDistanceRef = useRef<number>(0);
  const hitTargetsRef = useRef<ProjectedHit[]>([]);

  const updateZoom = (delta: number) => {
    const next = Math.max(0.85, Math.min(1.45, zoomRef.current + delta));
    zoomRef.current = next;
    setZoomDisplay(Math.round(next * 100));
  };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let animId = 0;
    let phase = 0;

    const resize = () => {
      const parent = canvas.parentElement;
      if (!parent) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(parent.clientWidth * dpr);
      canvas.height = Math.floor(parent.clientHeight * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();
    const observer = new ResizeObserver(resize);
    if (canvas.parentElement) observer.observe(canvas.parentElement);

    const render = () => {
      const width = canvas.clientWidth;
      const height = canvas.clientHeight;
      if (width === 0 || height === 0) {
        animId = requestAnimationFrame(render);
        return;
      }

      if (!isDraggingRef.current) {
        // Gentle oscillation keeps all 5 node labels cleanly visible in front
        phase += investigating ? 0.05 : 0.024;
        rotationRef.current.yaw = Math.sin(phase * 0.35) * 0.28;
      } else {
        phase += 0.03;
      }

      const { yaw, pitch } = rotationRef.current;
      const cx = width / 2;
      const cy = height / 2;
      const radius = Math.min(width, height) * 0.34 * zoomRef.current;

      ctx.clearRect(0, 0, width, height);

      const haloGrad = ctx.createRadialGradient(
        cx,
        cy,
        radius * 0.25,
        cx,
        cy,
        radius * 1.45
      );
      haloGrad.addColorStop(
        0,
        isRecovered ? "rgba(16, 185, 129, 0.2)" : "rgba(34, 211, 238, 0.14)"
      );
      haloGrad.addColorStop(1, "rgba(13, 18, 28, 0)");
      ctx.fillStyle = haloGrad;
      ctx.fillRect(0, 0, width, height);

      // 70% Safe Threshold Orbit Ring
      ctx.save();
      ctx.setLineDash([4, 5]);
      ctx.beginPath();
      ctx.arc(cx, cy, radius * 1.12, 0, Math.PI * 2);
      ctx.strokeStyle = "rgba(56, 189, 248, 0.28)";
      ctx.lineWidth = 1.1;
      ctx.stroke();
      ctx.restore();

      const sphereGrad = ctx.createRadialGradient(
        cx - radius * 0.28,
        cy - radius * 0.28,
        radius * 0.08,
        cx,
        cy,
        radius
      );
      sphereGrad.addColorStop(0, "#1c263b");
      sphereGrad.addColorStop(0.72, "#111724");
      sphereGrad.addColorStop(1, "#0b0f18");

      ctx.beginPath();
      ctx.arc(cx, cy, radius, 0, Math.PI * 2);
      ctx.fillStyle = sphereGrad;
      ctx.fill();
      ctx.lineWidth = 1.6;
      ctx.strokeStyle = isRecovered
        ? "rgba(52, 211, 153, 0.52)"
        : "rgba(56, 189, 248, 0.35)";
      ctx.stroke();

      for (const lat of [-0.55, 0, 0.55]) {
        const ringR = Math.sqrt(Math.max(0, 1 - lat * lat));
        ctx.beginPath();
        let started = false;
        for (let step = 0; step <= 64; step++) {
          const lon = (step / 64) * Math.PI * 2;
          const rot = rotatePoint(
            { x: Math.cos(lon) * ringR, y: lat, z: Math.sin(lon) * ringR },
            yaw,
            pitch
          );
          if (rot.z < -0.05) {
            started = false;
            continue;
          }
          const sx = cx + rot.x * radius;
          const sy = cy - rot.y * radius;
          if (!started) {
            ctx.moveTo(sx, sy);
            started = true;
          } else {
            ctx.lineTo(sx, sy);
          }
        }
        ctx.strokeStyle = "rgba(148, 163, 184, 0.14)";
        ctx.lineWidth = 1;
        ctx.stroke();
      }

      for (const dot of SURFACE_DOTS) {
        const rDot = rotatePoint(dot, yaw, pitch);
        if (rDot.z < -0.1) continue;
        const alpha = Math.max(0.1, (rDot.z + 0.1) * 0.28);
        ctx.beginPath();
        ctx.arc(
          cx + rDot.x * radius,
          cy - rDot.y * radius,
          rDot.z > 0.2 ? 1.4 : 0.95,
          0,
          Math.PI * 2
        );
        ctx.fillStyle = `rgba(148, 197, 233, ${alpha.toFixed(2)})`;
        ctx.fill();
      }

      const projected = nodes.map((node) => {
        const base = BASE_NODE_COORDS[node.id] || { x: 0, y: 0, z: 1 };
        let radialMultiplier = 1.0;

        if (node.id === "candidate" && typeof node.confidence === "number") {
          const clamped = Math.max(10, Math.min(100, node.confidence));
          radialMultiplier = 1.32 - (clamped / 100) * 0.31;
        } else if (node.id === "archive" && node.status === "neutral") {
          radialMultiplier = 1.18;
        }

        const rot = rotatePoint(
          {
            x: base.x * radialMultiplier,
            y: base.y * radialMultiplier,
            z: base.z * radialMultiplier,
          },
          yaw,
          pitch
        );
        return {
          ...node,
          rot,
          sx: cx + rot.x * radius,
          sy: cy - rot.y * radius,
        };
      });

      const targetProj = projected.find((n) => n.id === "target");

      if (targetProj) {
        for (const item of projected) {
          if (item.id === "target") continue;
          const isCandidateArc = item.id === "candidate";
          const isWinningRoute =
            isCandidateArc &&
            typeof item.confidence === "number" &&
            item.confidence >= 70;
          const isLowConf =
            isCandidateArc &&
            typeof item.confidence === "number" &&
            item.confidence < 70;

          const midX = (targetProj.sx + item.sx) / 2;
          const midY =
            (targetProj.sy + item.sy) / 2 -
            radius * (isCandidateArc ? 0.28 : 0.16);

          ctx.save();
          if (isLowConf) ctx.setLineDash([5, 5]);

          if (isWinningRoute) {
            ctx.beginPath();
            ctx.moveTo(targetProj.sx, targetProj.sy);
            ctx.quadraticCurveTo(midX, midY, item.sx, item.sy);
            ctx.shadowColor = "rgba(52, 211, 153, 0.9)";
            ctx.shadowBlur = 18;
            ctx.strokeStyle = "rgba(52, 211, 153, 0.55)";
            ctx.lineWidth = 6;
            ctx.stroke();
          }

          ctx.beginPath();
          ctx.moveTo(targetProj.sx, targetProj.sy);
          ctx.quadraticCurveTo(midX, midY, item.sx, item.sy);

          if (isCandidateArc) {
            ctx.strokeStyle = isWinningRoute
              ? "#6ee7b7"
              : STATUS_PALETTE[item.status].core;
            ctx.lineWidth = isWinningRoute ? 2.8 : 1.8;
            ctx.stroke();

            const t = (phase * (isWinningRoute ? 0.55 : 0.25)) % 1;
            const invT = 1 - t;
            const px =
              invT * invT * targetProj.sx +
              2 * invT * t * midX +
              t * t * item.sx;
            const py =
              invT * invT * targetProj.sy +
              2 * invT * t * midY +
              t * t * item.sy;

            ctx.beginPath();
            ctx.arc(px, py, isWinningRoute ? 4.4 : 2.8, 0, Math.PI * 2);
            ctx.fillStyle = isWinningRoute ? "#ffffff" : "#fbbf24";
            ctx.fill();
          } else {
            ctx.strokeStyle =
              selectedNode === item.id
                ? "rgba(56, 189, 248, 0.75)"
                : "rgba(148, 163, 184, 0.3)";
            ctx.lineWidth = selectedNode === item.id ? 2 : 1.2;
            ctx.stroke();
          }
          ctx.restore();
        }
      }

      projected.sort((a, b) => a.rot.z - b.rot.z);
      const newHits: ProjectedHit[] = [];
      const placedBoxes: Array<{ x: number; y: number; w: number; h: number }> = [];

      for (const item of projected) {
        const isFront = item.rot.z >= -0.35;
        const isSelected = item.id === selectedNode || item.id === hoveredNode;
        const isKeyNode = item.id === "target" || item.id === "candidate";
        const palette = STATUS_PALETTE[item.status];
        const nodeRadius = isSelected ? 11 : isKeyNode ? 9.5 : 8;

        newHits.push({ id: item.id, x: item.sx, y: item.sy, z: item.rot.z });

        ctx.save();
        ctx.globalAlpha = isFront ? 1 : 0.78;

        if (isSelected || isKeyNode) {
          const pulseR =
            nodeRadius + (isSelected ? 6.5 + Math.sin(phase * 1.4) * 2.5 : 5);
          ctx.beginPath();
          ctx.arc(item.sx, item.sy, pulseR, 0, Math.PI * 2);
          ctx.strokeStyle = palette.ring;
          ctx.lineWidth = isSelected ? 2.4 : 1.5;
          ctx.stroke();
        }

        ctx.beginPath();
        ctx.arc(item.sx, item.sy, nodeRadius + 6, 0, Math.PI * 2);
        ctx.fillStyle = palette.glow;
        ctx.fill();

        ctx.beginPath();
        ctx.arc(item.sx, item.sy, nodeRadius, 0, Math.PI * 2);
        ctx.fillStyle = palette.core;
        ctx.fill();

        // Always render label pill for every node with collision avoidance
        ctx.font = "600 11.5px ui-monospace, SFMono-Regular, Menlo, monospace";
        const textMetrics = ctx.measureText(item.tag);
        const padX = 8;
        const pillW = textMetrics.width + padX * 2;
        const pillH = 22;

        let pillX =
          item.sx >= cx ? item.sx + nodeRadius + 7 : item.sx - nodeRadius - 7 - pillW;
        if (pillX + pillW > width - 8) {
          pillX = item.sx - nodeRadius - 7 - pillW;
        }
        if (pillX < 8) {
          pillX = item.sx + nodeRadius + 7;
        }
        pillX = Math.max(8, Math.min(width - pillW - 8, pillX));

        let pillY = Math.max(
          8,
          Math.min(height - pillH - 8, item.sy - pillH / 2)
        );

        for (const box of placedBoxes) {
          const overlapX = pillX < box.x + box.w + 4 && pillX + pillW + 4 > box.x;
          const overlapY = pillY < box.y + box.h + 4 && pillY + pillH + 4 > box.y;
          if (overlapX && overlapY) {
            pillY = Math.min(height - pillH - 8, box.y + box.h + 6);
          }
        }
        placedBoxes.push({ x: pillX, y: pillY, w: pillW, h: pillH });

        ctx.fillStyle = "rgba(11, 16, 26, 0.94)";
        ctx.beginPath();
        ctx.roundRect(pillX, pillY, pillW, pillH, 6);
        ctx.fill();
        ctx.lineWidth = 1.2;
        ctx.strokeStyle = isSelected ? palette.core : "rgba(71, 85, 105, 0.8)";
        ctx.stroke();

        ctx.fillStyle = isSelected ? "#ffffff" : "#e2e8f0";
        ctx.fillText(item.tag, pillX + padX, pillY + 15);

        ctx.restore();
      }

      hitTargetsRef.current = newHits;
      animId = requestAnimationFrame(render);
    };

    animId = requestAnimationFrame(render);
    return () => {
      cancelAnimationFrame(animId);
      observer.disconnect();
    };
  }, [nodes, selectedNode, hoveredNode, investigating, isRecovered]);

  const findClosestNode = (clientX: number, clientY: number): NodeKey | null => {
    if (!canvasRef.current) return null;
    const rect = canvasRef.current.getBoundingClientRect();
    const x = clientX - rect.left;
    const y = clientY - rect.top;

    let closest: ProjectedHit | null = null;
    let minDist = 36;
    for (const hit of hitTargetsRef.current) {
      const dist = Math.hypot(x - hit.x, y - hit.y);
      if (dist < minDist) {
        minDist = dist;
        closest = hit;
      }
    }
    return closest ? closest.id : null;
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    isDraggingRef.current = true;
    dragDistanceRef.current = 0;
    lastPointerRef.current = { x: e.clientX, y: e.clientY };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (isDraggingRef.current) {
      const dx = e.clientX - lastPointerRef.current.x;
      const dy = e.clientY - lastPointerRef.current.y;
      dragDistanceRef.current += Math.hypot(dx, dy);
      lastPointerRef.current = { x: e.clientX, y: e.clientY };
      rotationRef.current.yaw += dx * 0.008;
      rotationRef.current.pitch = Math.max(
        -1.05,
        Math.min(1.05, rotationRef.current.pitch + dy * 0.008)
      );
      return;
    }
    setHoveredNode(findClosestNode(e.clientX, e.clientY));
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (isDraggingRef.current) {
      isDraggingRef.current = false;
      try {
        e.currentTarget.releasePointerCapture(e.pointerId);
      } catch {
        // ignore
      }
    }
    if (dragDistanceRef.current < 6) {
      const hit = findClosestNode(e.clientX, e.clientY);
      if (hit) onSelectNode(hit);
    }
  };

  const activeInspectNode =
    nodes.find((n) => n.id === (hoveredNode || selectedNode)) || nodes[0];
  const activeStyle = STATUS_PALETTE[activeInspectNode?.status || "neutral"];

  return (
    <div className="overflow-hidden rounded-2xl border border-slate-800 bg-[#111622]">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 px-4 py-3">
        <div>
          <div className="flex items-center gap-2 text-sm font-semibold text-white">
            <Compass className="h-4 w-4 text-cyan-400" />
            <span>3D Recovery Evidence Globe</span>
          </div>
          <p className="mt-0.5 text-xs text-slate-400">
            Dashed ring = 70% threshold · Tap any node for evidence
          </p>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => updateZoom(-0.15)}
            aria-label="Zoom out"
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-700/80 bg-[#161D2C] text-slate-300 hover:border-cyan-400/50 hover:text-white"
          >
            <Minus className="h-4 w-4" />
          </button>
          <span className="min-w-[46px] text-center font-mono text-xs text-slate-400">
            {zoomDisplay}%
          </span>
          <button
            type="button"
            onClick={() => updateZoom(0.15)}
            aria-label="Zoom in"
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-700/80 bg-[#161D2C] text-slate-300 hover:border-cyan-400/50 hover:text-white"
          >
            <Plus className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => {
              rotationRef.current = { yaw: 0.06, pitch: 0.12 };
              zoomRef.current = 1.0;
              setZoomDisplay(100);
            }}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-700/80 bg-[#161D2C] px-2.5 text-xs font-medium text-slate-300 hover:border-cyan-400/50 hover:text-white"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Reset</span>
          </button>
        </div>
      </div>

      <div
        onWheel={(e) => updateZoom(e.deltaY < 0 ? 0.08 : -0.08)}
        className="relative h-[370px] w-full bg-[#0D121C] sm:h-[430px]"
      >
        <canvas
          ref={canvasRef}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerLeave={() => setHoveredNode(null)}
          className="h-full w-full cursor-grab touch-none active:cursor-grabbing"
        />
      </div>

      <div className="flex flex-wrap gap-2 border-t border-slate-800 bg-[#111622] px-4 py-3">
        {nodes.map((node) => {
          const active = node.id === (hoveredNode || selectedNode);
          const style = STATUS_PALETTE[node.status];
          return (
            <button
              key={node.id}
              type="button"
              onClick={() => onSelectNode(node.id)}
              className={`min-h-[38px] rounded-xl border px-3 py-1.5 font-mono text-xs font-medium transition ${
                active
                  ? "border-cyan-400 bg-cyan-400/20 text-white shadow-sm"
                  : `${style.pill} opacity-90 hover:opacity-100`
              }`}
            >
              {node.tag}
            </button>
          );
        })}
      </div>

      {activeInspectNode && (
        <div className="border-t border-slate-800 bg-[#161D2C] p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-cyan-400" />
              <span className="text-xs font-semibold uppercase tracking-wider text-slate-300">
                Node Evidence Inspector
              </span>
            </div>
            <span
              className={`rounded-md border px-2.5 py-0.5 font-mono text-xs font-medium ${activeStyle.badge}`}
            >
              {activeInspectNode.tag}
            </span>
          </div>

          <p className="mt-2 break-all font-mono text-sm font-semibold text-white">
            {activeInspectNode.evidenceTitle}
          </p>
          <p className="mt-1 text-sm leading-relaxed text-slate-300">
            {activeInspectNode.evidenceDetail}
          </p>
        </div>
      )}
    </div>
  );
}
