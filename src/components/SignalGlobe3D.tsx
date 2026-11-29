"use client";

import React, { useEffect, useRef } from "react";
import { Compass, RotateCcw } from "lucide-react";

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

const NODE_SPHERE_COORDS: Record<NodeKey, Vec3> = {
  target: { x: 0.0, y: 0.18, z: 0.98 },
  parent: { x: -0.68, y: 0.52, z: 0.51 },
  candidate: { x: 0.72, y: 0.36, z: 0.59 },
  redirect: { x: 0.42, y: -0.64, z: 0.64 },
  archive: { x: -0.58, y: -0.48, z: 0.66 },
};

const STATUS_COLORS: Record<
  GlobeNodeInfo["status"],
  { core: string; glow: string; badge: string }
> = {
  broken: {
    core: "#fb7185",
    glow: "rgba(251, 113, 133, 0.35)",
    badge: "border-rose-500/40 bg-rose-500/15 text-rose-300",
  },
  recovered: {
    core: "#34d399",
    glow: "rgba(52, 211, 153, 0.35)",
    badge: "border-emerald-500/40 bg-emerald-500/15 text-emerald-300",
  },
  archive: {
    core: "#fbbf24",
    glow: "rgba(251, 191, 36, 0.35)",
    badge: "border-amber-500/40 bg-amber-500/15 text-amber-300",
  },
  neutral: {
    core: "#38bdf8",
    glow: "rgba(56, 189, 248, 0.32)",
    badge: "border-cyan-500/40 bg-cyan-500/15 text-cyan-200",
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
    yaw: 0.25,
    pitch: 0.16,
  });
  const isDraggingRef = useRef<boolean>(false);
  const lastPointerRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const dragDistanceRef = useRef<number>(0);
  const hitTargetsRef = useRef<ProjectedHit[]>([]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let animId = 0;
    let pulsePhase = 0;

    const resize = () => {
      const parent = canvas.parentElement;
      if (!parent) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const width = parent.clientWidth;
      const height = parent.clientHeight;
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();
    const observer = new ResizeObserver(resize);
    if (canvas.parentElement) {
      observer.observe(canvas.parentElement);
    }

    const render = () => {
      const width = canvas.clientWidth;
      const height = canvas.clientHeight;
      if (width === 0 || height === 0) {
        animId = requestAnimationFrame(render);
        return;
      }

      if (!isDraggingRef.current) {
        rotationRef.current.yaw += investigating ? 0.0085 : 0.0028;
      }
      pulsePhase += 0.04;

      const { yaw, pitch } = rotationRef.current;
      const cx = width / 2;
      const cy = height / 2;
      const radius = Math.min(width, height) * 0.34;

      ctx.clearRect(0, 0, width, height);

      // Ambient atmospheric glow behind round globe
      const haloGrad = ctx.createRadialGradient(
        cx,
        cy,
        radius * 0.2,
        cx,
        cy,
        radius * 1.48
      );
      if (isRecovered) {
        haloGrad.addColorStop(0, "rgba(16, 185, 129, 0.16)");
        haloGrad.addColorStop(0.6, "rgba(6, 182, 212, 0.07)");
      } else {
        haloGrad.addColorStop(0, "rgba(34, 211, 238, 0.15)");
        haloGrad.addColorStop(0.6, "rgba(14, 165, 233, 0.06)");
      }
      haloGrad.addColorStop(1, "rgba(8, 10, 15, 0)");
      ctx.fillStyle = haloGrad;
      ctx.fillRect(0, 0, width, height);

      // Core shaded round sphere
      const sphereGrad = ctx.createRadialGradient(
        cx - radius * 0.28,
        cy - radius * 0.28,
        radius * 0.1,
        cx,
        cy,
        radius
      );
      sphereGrad.addColorStop(0, "#131c2e");
      sphereGrad.addColorStop(0.7, "#0b101b");
      sphereGrad.addColorStop(1, "#070a11");

      ctx.beginPath();
      ctx.arc(cx, cy, radius, 0, Math.PI * 2);
      ctx.fillStyle = sphereGrad;
      ctx.fill();
      ctx.lineWidth = 1.25;
      ctx.strokeStyle = isRecovered
        ? "rgba(52, 211, 153, 0.35)"
        : "rgba(56, 189, 248, 0.32)";
      ctx.stroke();

      // Latitude parallels
      const latitudes = [-0.65, -0.32, 0, 0.32, 0.65];
      for (const lat of latitudes) {
        const ringR = Math.sqrt(Math.max(0, 1 - lat * lat));
        ctx.beginPath();
        let started = false;
        for (let step = 0; step <= 64; step++) {
          const lon = (step / 64) * Math.PI * 2;
          const rotated = rotatePoint(
            {
              x: Math.cos(lon) * ringR,
              y: lat,
              z: Math.sin(lon) * ringR,
            },
            yaw,
            pitch
          );
          if (rotated.z < -0.05) {
            started = false;
            continue;
          }
          const sx = cx + rotated.x * radius;
          const sy = cy - rotated.y * radius;
          if (!started) {
            ctx.moveTo(sx, sy);
            started = true;
          } else {
            ctx.lineTo(sx, sy);
          }
        }
        ctx.strokeStyle = "rgba(56, 189, 248, 0.12)";
        ctx.lineWidth = 1;
        ctx.stroke();
      }

      // Longitude meridians
      for (let m = 0; m < 6; m++) {
        const lonOffset = (m / 6) * Math.PI;
        ctx.beginPath();
        let started = false;
        for (let step = 0; step <= 64; step++) {
          const angle = (step / 64) * Math.PI * 2;
          const rotated = rotatePoint(
            {
              x: Math.cos(angle) * Math.cos(lonOffset),
              y: Math.sin(angle),
              z: Math.cos(angle) * Math.sin(lonOffset),
            },
            yaw,
            pitch
          );
          if (rotated.z < -0.05) {
            started = false;
            continue;
          }
          const sx = cx + rotated.x * radius;
          const sy = cy - rotated.y * radius;
          if (!started) {
            ctx.moveTo(sx, sy);
            started = true;
          } else {
            ctx.lineTo(sx, sy);
          }
        }
        ctx.strokeStyle = "rgba(56, 189, 248, 0.11)";
        ctx.lineWidth = 1;
        ctx.stroke();
      }

      // Dotted globe surface grid
      for (const dot of SURFACE_DOTS) {
        const rDot = rotatePoint(dot, yaw, pitch);
        if (rDot.z < -0.15) continue;
        const alpha = Math.max(0.08, (rDot.z + 0.15) * 0.32);
        ctx.beginPath();
        ctx.arc(
          cx + rDot.x * radius,
          cy - rDot.y * radius,
          rDot.z > 0 ? 1.35 : 0.95,
          0,
          Math.PI * 2
        );
        ctx.fillStyle = `rgba(125, 211, 252, ${alpha.toFixed(2)})`;
        ctx.fill();
      }

      // Inclined orbital telemetry ring
      ctx.beginPath();
      for (let step = 0; step <= 80; step++) {
        const a = (step / 80) * Math.PI * 2;
        const orbitPt = rotatePoint(
          {
            x: Math.cos(a) * 1.24,
            y: Math.sin(a) * 0.26,
            z: Math.sin(a) * 1.24,
          },
          yaw * 0.6,
          pitch + 0.25
        );
        const sx = cx + orbitPt.x * radius;
        const sy = cy - orbitPt.y * radius;
        if (step === 0) ctx.moveTo(sx, sy);
        else ctx.lineTo(sx, sy);
      }
      ctx.strokeStyle = isRecovered
        ? "rgba(52, 211, 153, 0.28)"
        : "rgba(34, 211, 238, 0.24)";
      ctx.lineWidth = 1.2;
      ctx.stroke();

      // Project evidence nodes
      const projected = nodes.map((node) => {
        const base = NODE_SPHERE_COORDS[node.id] || { x: 0, y: 0, z: 1 };
        const rot = rotatePoint(base, yaw, pitch);
        return {
          ...node,
          rot,
          sx: cx + rot.x * radius,
          sy: cy - rot.y * radius,
        };
      });

      const targetProj = projected.find((n) => n.id === "target");

      // Draw curved signal arcs from target to all connected nodes
      if (targetProj) {
        for (const item of projected) {
          if (item.id === "target") continue;
          const midX = (targetProj.sx + item.sx) / 2;
          const midY = (targetProj.sy + item.sy) / 2 - radius * 0.22;
          const isSelectedArc =
            selectedNode === item.id || selectedNode === "target";

          ctx.beginPath();
          ctx.moveTo(targetProj.sx, targetProj.sy);
          ctx.quadraticCurveTo(midX, midY, item.sx, item.sy);
          ctx.strokeStyle = isSelectedArc
            ? "rgba(34, 211, 238, 0.55)"
            : "rgba(148, 163, 184, 0.22)";
          ctx.lineWidth = isSelectedArc ? 1.6 : 1;
          ctx.stroke();
        }
      }

      // Depth sort back-to-front
      projected.sort((a, b) => a.rot.z - b.rot.z);

      const newHits: ProjectedHit[] = [];

      for (const item of projected) {
        const isFront = item.rot.z >= -0.15;
        const isSelected = item.id === selectedNode;
        const palette = STATUS_COLORS[item.status];
        const nodeRadius = isSelected ? 7.5 : isFront ? 5.5 : 4;

        newHits.push({
          id: item.id,
          x: item.sx,
          y: item.sy,
          z: item.rot.z,
        });

        ctx.save();
        ctx.globalAlpha = isFront ? 1 : 0.35;

        // Pulse halo on selected node
        if (isSelected) {
          const pulseR = nodeRadius + 5 + Math.sin(pulsePhase) * 2.5;
          ctx.beginPath();
          ctx.arc(item.sx, item.sy, pulseR, 0, Math.PI * 2);
          ctx.strokeStyle = palette.core;
          ctx.lineWidth = 1.5;
          ctx.stroke();
        }

        // Outer glow
        ctx.beginPath();
        ctx.arc(item.sx, item.sy, nodeRadius + 4, 0, Math.PI * 2);
        ctx.fillStyle = palette.glow;
        ctx.fill();

        // Node core
        ctx.beginPath();
        ctx.arc(item.sx, item.sy, nodeRadius, 0, Math.PI * 2);
        ctx.fillStyle = palette.core;
        ctx.fill();

        // Label tag on front hemisphere
        if (isFront || isSelected) {
          ctx.font = "600 11px ui-monospace, SFMono-Regular, Menlo, monospace";
          ctx.fillStyle = isSelected ? "#ffffff" : "#cbd5e1";
          ctx.fillText(item.tag, item.sx + 10, item.sy + 4);
        }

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
  }, [nodes, selectedNode, investigating, isRecovered]);

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    isDraggingRef.current = true;
    dragDistanceRef.current = 0;
    lastPointerRef.current = { x: e.clientX, y: e.clientY };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isDraggingRef.current) return;
    const dx = e.clientX - lastPointerRef.current.x;
    const dy = e.clientY - lastPointerRef.current.y;
    dragDistanceRef.current += Math.hypot(dx, dy);
    lastPointerRef.current = { x: e.clientX, y: e.clientY };

    rotationRef.current.yaw += dx * 0.008;
    rotationRef.current.pitch = Math.max(
      -1.1,
      Math.min(1.1, rotationRef.current.pitch + dy * 0.008)
    );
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

    if (dragDistanceRef.current < 6 && canvasRef.current) {
      const rect = canvasRef.current.getBoundingClientRect();
      const clickX = e.clientX - rect.left;
      const clickY = e.clientY - rect.top;

      let closest: ProjectedHit | null = null;
      let minDist = 28;
      for (const hit of hitTargetsRef.current) {
        const dist = Math.hypot(clickX - hit.x, clickY - hit.y);
        if (dist < minDist) {
          minDist = dist;
          closest = hit;
        }
      }
      if (closest) {
        onSelectNode(closest.id);
      }
    }
  };

  return (
    <div className="overflow-hidden rounded-2xl border border-[#1E2430] bg-[#080A0F]">
      <div className="flex items-center justify-between border-b border-[#1E2430] px-4 py-2.5 font-mono text-xs">
        <div className="flex items-center gap-2 text-cyan-300">
          <Compass className="h-4 w-4" />
          <span>3D RECOVERY EVIDENCE GLOBE</span>
        </div>
        <div className="flex items-center gap-3 text-zinc-400">
          <span className="hidden sm:inline">Drag to orbit · Tap node</span>
          <button
            type="button"
            onClick={() => {
              rotationRef.current = { yaw: 0.25, pitch: 0.16 };
            }}
            className="inline-flex items-center gap-1 rounded border border-[#1E2430] bg-[#0E121A] px-2 py-0.5 text-[11px] text-zinc-300 hover:border-cyan-500/40 hover:text-cyan-200"
          >
            <RotateCcw className="h-3 w-3" />
            Reset View
          </button>
        </div>
      </div>

      <div className="relative h-[300px] w-full sm:h-[340px]">
        <canvas
          ref={canvasRef}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          className="h-full w-full cursor-grab touch-none active:cursor-grabbing"
        />
      </div>

      <div className="flex flex-wrap gap-1.5 border-t border-[#1E2430] bg-[#0B0F17] px-3 py-2.5">
        {nodes.map((node) => {
          const active = node.id === selectedNode;
          const style = STATUS_COLORS[node.status];
          return (
            <button
              key={node.id}
              type="button"
              onClick={() => onSelectNode(node.id)}
              className={`min-h-[34px] rounded-lg border px-2.5 py-1 font-mono text-[11px] transition ${
                active
                  ? "border-cyan-400 bg-cyan-500/20 font-semibold text-white"
                  : `${style.badge} opacity-85 hover:opacity-100`
              }`}
            >
              {node.tag}
            </button>
          );
        })}
      </div>
    </div>
  );
}
