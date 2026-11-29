"use client";

import React, { useEffect, useRef } from "react";
import * as THREE from "three";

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

interface SignalGlobe3DProps {
  nodes: GlobeNodeInfo[];
  selectedNode: NodeKey;
  onSelectNode: (id: NodeKey) => void;
  investigating: boolean;
  isRecovered: boolean;
}

const NODE_POSITIONS: Record<NodeKey, [number, number, number]> = {
  target: [0, 0.35, 1.55],
  parent: [-1.35, 0.75, 0.55],
  candidate: [1.38, 0.52, 0.65],
  redirect: [1.05, -0.95, 0.72],
  archive: [-1.12, -0.82, 0.78],
};

function getNodeColor(status: GlobeNodeInfo["status"]): number {
  switch (status) {
    case "broken":
      return 0xf43f5e;
    case "recovered":
      return 0x22d3ee;
    case "archive":
      return 0xf59e0b;
    default:
      return 0x64748b;
  }
}

export default function SignalGlobe3D({
  nodes,
  selectedNode,
  onSelectNode,
  investigating,
  isRecovered,
}: SignalGlobe3DProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const selectedRef = useRef<NodeKey>(selectedNode);
  const onSelectRef = useRef(onSelectNode);

  useEffect(() => {
    selectedRef.current = selectedNode;
  }, [selectedNode]);

  useEffect(() => {
    onSelectRef.current = onSelectNode;
  }, [onSelectNode]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const width = container.clientWidth || 600;
    const height = container.clientHeight || 360;

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 100);
    camera.position.set(0, 0.2, 4.4);

    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: true,
      powerPreference: "high-performance",
    });
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    container.innerHTML = "";
    container.appendChild(renderer.domElement);

    const worldGroup = new THREE.Group();
    scene.add(worldGroup);

    // Core Wireframe Globe
    const sphereGeo = new THREE.SphereGeometry(1.42, 28, 28);
    const wireMat = new THREE.MeshBasicMaterial({
      color: isRecovered ? 0x10b981 : 0x22d3ee,
      wireframe: true,
      transparent: true,
      opacity: 0.16,
    });
    const globeMesh = new THREE.Mesh(sphereGeo, wireMat);
    worldGroup.add(globeMesh);

    // Inner Dark Core
    const coreGeo = new THREE.SphereGeometry(1.38, 24, 24);
    const coreMat = new THREE.MeshBasicMaterial({
      color: 0x070a10,
      transparent: true,
      opacity: 0.88,
    });
    worldGroup.add(new THREE.Mesh(coreGeo, coreMat));

    // Orbital Telemetry Ring
    const ringGeo = new THREE.RingGeometry(1.85, 1.88, 64);
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0x22d3ee,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.25,
    });
    const ringMesh = new THREE.Mesh(ringGeo, ringMat);
    ringMesh.rotation.x = Math.PI / 2.6;
    ringMesh.rotation.y = 0.25;
    worldGroup.add(ringMesh);

    // Build Interactive Nodes & Arcs from Target
    const nodeMeshes: THREE.Mesh[] = [];
    const hitTargets: THREE.Mesh[] = [];
    const targetVec = new THREE.Vector3(...NODE_POSITIONS.target);

    nodes.forEach((n) => {
      const pos = new THREE.Vector3(...NODE_POSITIONS[n.id]);
      const colorHex = getNodeColor(n.status);

      const sphere = new THREE.Mesh(
        new THREE.SphereGeometry(n.id === "target" ? 0.13 : 0.105, 20, 20),
        new THREE.MeshBasicMaterial({ color: colorHex })
      );
      sphere.position.copy(pos);
      sphere.userData = { nodeId: n.id };
      worldGroup.add(sphere);
      nodeMeshes.push(sphere);

      // Larger invisible hit sphere for effortless mobile tapping
      const hitMesh = new THREE.Mesh(
        new THREE.SphereGeometry(0.28, 12, 12),
        new THREE.MeshBasicMaterial({ visible: false })
      );
      hitMesh.position.copy(pos);
      hitMesh.userData = { nodeId: n.id };
      worldGroup.add(hitMesh);
      hitTargets.push(hitMesh);

      if (n.id !== "target") {
        const mid = targetVec
          .clone()
          .add(pos)
          .multiplyScalar(0.5)
          .normalize()
          .multiplyScalar(1.82);
        const curve = new THREE.QuadraticBezierCurve3(targetVec, mid, pos);
        const points = curve.getPoints(28);
        const lineGeo = new THREE.BufferGeometry().setFromPoints(points);
        const lineMat = new THREE.LineBasicMaterial({
          color: colorHex,
          transparent: true,
          opacity: 0.55,
        });
        worldGroup.add(new THREE.Line(lineGeo, lineMat));
      }
    });

    // Pointer / Touch Orbit + Tap Raycasting
    let isDragging = false;
    let pointerDownPos = { x: 0, y: 0 };
    let prevPointer = { x: 0, y: 0 };
    let autoRotate = true;
    const raycaster = new THREE.Raycaster();
    const pointerNdc = new THREE.Vector2();

    const handlePointerDown = (e: PointerEvent) => {
      isDragging = true;
      autoRotate = false;
      pointerDownPos = { x: e.clientX, y: e.clientY };
      prevPointer = { x: e.clientX, y: e.clientY };
    };

    const handlePointerMove = (e: PointerEvent) => {
      if (!isDragging) return;
      const dx = e.clientX - prevPointer.x;
      const dy = e.clientY - prevPointer.y;
      worldGroup.rotation.y += dx * 0.008;
      worldGroup.rotation.x = Math.max(
        -0.9,
        Math.min(0.9, worldGroup.rotation.x + dy * 0.006)
      );
      prevPointer = { x: e.clientX, y: e.clientY };
    };

    const handlePointerUp = (e: PointerEvent) => {
      isDragging = false;
      const moved = Math.hypot(
        e.clientX - pointerDownPos.x,
        e.clientY - pointerDownPos.y
      );
      if (moved < 8) {
        const rect = renderer.domElement.getBoundingClientRect();
        pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
        pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
        raycaster.setFromCamera(pointerNdc, camera);
        const intersects = raycaster.intersectObjects(hitTargets, false);
        if (intersects.length > 0) {
          const hitId = intersects[0].object.userData?.nodeId as NodeKey;
          if (hitId) {
            onSelectRef.current(hitId);
          }
        }
      }
    };

    const handleWheel = (e: WheelEvent) => {
      e.preventDefault();
      camera.position.z = Math.max(
        2.8,
        Math.min(6.2, camera.position.z + e.deltaY * 0.003)
      );
    };

    const domEl = renderer.domElement;
    domEl.style.touchAction = "none";
    domEl.addEventListener("pointerdown", handlePointerDown);
    domEl.addEventListener("pointermove", handlePointerMove);
    domEl.addEventListener("pointerup", handlePointerUp);
    domEl.addEventListener("wheel", handleWheel, { passive: false });

    const handleResize = () => {
      if (!container) return;
      const w = container.clientWidth || 600;
      const h = container.clientHeight || 360;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener("resize", handleResize);

    let frameId = 0;
    const clock = new THREE.Clock();

    const animate = () => {
      frameId = requestAnimationFrame(animate);
      const elapsed = clock.getElapsedTime();

      if (autoRotate) {
        worldGroup.rotation.y += investigating ? 0.012 : 0.0032;
      }

      nodeMeshes.forEach((mesh) => {
        const id = mesh.userData.nodeId as NodeKey;
        const isSel = id === selectedRef.current;
        const pulse = isSel ? 1.35 + Math.sin(elapsed * 5) * 0.15 : 1.0;
        mesh.scale.setScalar(pulse);
      });

      renderer.render(scene, camera);
    };
    animate();

    return () => {
      cancelAnimationFrame(frameId);
      window.removeEventListener("resize", handleResize);
      domEl.removeEventListener("pointerdown", handlePointerDown);
      domEl.removeEventListener("pointermove", handlePointerMove);
      domEl.removeEventListener("pointerup", handlePointerUp);
      domEl.removeEventListener("wheel", handleWheel);
      renderer.dispose();
    };
  }, [nodes, investigating, isRecovered]);

  return (
    <div className="relative overflow-hidden rounded-2xl border border-[#1E2430] bg-[#080B10]">
      <div className="pointer-events-none absolute left-4 top-3.5 z-10 flex items-center gap-2 font-mono text-xs text-zinc-400">
        <span className="h-2 w-2 rounded-full bg-cyan-400" />
        <span>3D RECOVERY EVIDENCE GLOBE</span>
      </div>

      <div ref={mountRef} className="h-[340px] w-full sm:h-[400px]" />

      {/* Direct Thumb-Friendly Node Selector Strip */}
      <div className="border-t border-[#1E2430] bg-[#0B0F17] px-3 py-2.5">
        <p className="mb-2 font-mono text-[11px] text-zinc-500">
          Drag globe to orbit · Scroll to zoom · Tap any node to inspect
          evidence:
        </p>
        <div className="flex flex-wrap gap-1.5">
          {nodes.map((node) => {
            const active = node.id === selectedNode;
            return (
              <button
                key={node.id}
                type="button"
                onClick={() => onSelectNode(node.id)}
                className={`min-h-[36px] rounded-lg border px-2.5 py-1.5 font-mono text-xs transition ${
                  active
                    ? "border-cyan-400 bg-cyan-500/20 font-semibold text-cyan-200"
                    : "border-[#1E2430] bg-[#0E121A] text-zinc-300 hover:border-zinc-700"
                }`}
              >
                {node.tag}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
