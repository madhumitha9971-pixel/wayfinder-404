"use client";

import React, { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { RotateCcw, Sparkles, Globe, Activity } from "lucide-react";

export type NodeKey = "target" | "parent" | "candidate" | "redirect" | "archive";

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

const NODE_SPHERICAL_COORDS: Record<NodeKey, { lat: number; lon: number }> = {
  target: { lat: 14, lon: 15 },
  parent: { lat: 42, lon: -32 },
  candidate: { lat: 24, lon: 68 },
  redirect: { lat: -28, lon: -42 },
  archive: { lat: -22, lon: 54 },
};

function latLonToVector3(lat: number, lon: number, radius: number): THREE.Vector3 {
  const phi = ((90 - lat) * Math.PI) / 180;
  const theta = ((lon + 180) * Math.PI) / 180;
  return new THREE.Vector3(
    -radius * Math.sin(phi) * Math.cos(theta),
    radius * Math.cos(phi),
    radius * Math.sin(phi) * Math.sin(theta)
  );
}

export default function SignalGlobe3D({
  nodes,
  selectedNode,
  onSelectNode,
  investigating,
  isRecovered,
}: SignalGlobe3DProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [webglSupported, setWebglSupported] = useState(true);
  const [viewMode, setViewMode] = useState<"globe" | "tunnel">("globe");
  const [autoRotate, setAutoRotate] = useState(true);

  const selectedNodeRef = useRef<NodeKey>(selectedNode);
  const investigatingRef = useRef<boolean>(investigating);
  const isRecoveredRef = useRef<boolean>(isRecovered);
  const viewModeRef = useRef<"globe" | "tunnel">(viewMode);
  const autoRotateRef = useRef<boolean>(autoRotate);
  const onSelectNodeRef = useRef(onSelectNode);
  const nodesRef = useRef(nodes);

  const targetRotRef = useRef({ x: 0.22, y: -0.35 });
  const zoomRef = useRef(4.6);

  useEffect(() => {
    selectedNodeRef.current = selectedNode;
  }, [selectedNode]);

  useEffect(() => {
    investigatingRef.current = investigating;
  }, [investigating]);

  useEffect(() => {
    isRecoveredRef.current = isRecovered;
  }, [isRecovered]);

  useEffect(() => {
    viewModeRef.current = viewMode;
  }, [viewMode]);

  useEffect(() => {
    autoRotateRef.current = autoRotate;
  }, [autoRotate]);

  useEffect(() => {
    onSelectNodeRef.current = onSelectNode;
  }, [onSelectNode]);

  useEffect(() => {
    nodesRef.current = nodes;
  }, [nodes]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: true,
        powerPreference: "high-performance",
      });
    } catch {
      setWebglSupported(false);
      return;
    }

    const gl = renderer.getContext();
    if (!gl) {
      setWebglSupported(false);
      return;
    }

    const width = container.clientWidth || 640;
    const height = container.clientHeight || 420;
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    container.innerHTML = "";
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(45, width / height, 0.1, 100);
    camera.position.set(0, 0.2, zoomRef.current);

    // Master interactive group
    const worldGroup = new THREE.Group();
    scene.add(worldGroup);

    // 1. Core Dark Graphite Sphere
    const coreGeo = new THREE.SphereGeometry(1.52, 48, 48);
    const coreMat = new THREE.MeshBasicMaterial({
      color: 0x090d16,
      transparent: true,
      opacity: 0.94,
    });
    const coreMesh = new THREE.Mesh(coreGeo, coreMat);
    worldGroup.add(coreMesh);

    // 2. Geodesic Digital Wireframe Lattice
    const wireGeo = new THREE.IcosahedronGeometry(1.55, 3);
    const wireMat = new THREE.MeshBasicMaterial({
      color: 0x1e3a5f,
      wireframe: true,
      transparent: true,
      opacity: 0.26,
    });
    const wireMesh = new THREE.Mesh(wireGeo, wireMat);
    worldGroup.add(wireMesh);

    // 3. Equatorial & Orbital Scanner Rings
    const ringGeo = new THREE.RingGeometry(1.88, 1.9, 96);
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0x22d3ee,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.24,
    });
    const equatorRing = new THREE.Mesh(ringGeo, ringMat);
    equatorRing.rotation.x = Math.PI / 2.2;
    worldGroup.add(equatorRing);

    const scannerArcGeo = new THREE.RingGeometry(1.94, 2.02, 64, 1, 0, Math.PI * 0.45);
    const scannerArcMat = new THREE.MeshBasicMaterial({
      color: 0x22d3ee,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.55,
    });
    const scannerArc = new THREE.Mesh(scannerArcGeo, scannerArcMat);
    scannerArc.rotation.x = Math.PI / 2.2;
    worldGroup.add(scannerArc);

    // 4. Global Ambient Network Particle Cloud
    const particleCount = 420;
    const particlePositions = new Float32Array(particleCount * 3);
    for (let i = 0; i < particleCount; i++) {
      const u = Math.random();
      const v = Math.random();
      const theta = u * 2.0 * Math.PI;
      const phi = Math.acos(2.0 * v - 1.0);
      const r = 1.58 + Math.random() * 0.08;
      particlePositions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      particlePositions[i * 3 + 1] = r * Math.cos(phi);
      particlePositions[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);
    }
    const particlesGeo = new THREE.BufferGeometry();
    particlesGeo.setAttribute(
      "position",
      new THREE.BufferAttribute(particlePositions, 3)
    );
    const particlesMat = new THREE.PointsMaterial({
      color: 0x38bdf8,
      size: 0.024,
      transparent: true,
      opacity: 0.65,
    });
    const particlePoints = new THREE.Points(particlesGeo, particlesMat);
    worldGroup.add(particlePoints);

    // 5. Lost Signal Tunnel Rings (visible when Tunnel mode or Investigating)
    const tunnelGroup = new THREE.Group();
    const tunnelRings: THREE.Mesh[] = [];
    for (let i = 0; i < 14; i++) {
      const tGeo = new THREE.TorusGeometry(0.65 + (i % 3) * 0.08, 0.009, 8, 48);
      const tMat = new THREE.MeshBasicMaterial({
        color: i % 4 === 0 ? 0xf59e0b : 0x22d3ee,
        transparent: true,
        opacity: 0.35,
      });
      const tMesh = new THREE.Mesh(tGeo, tMat);
      tMesh.position.z = -6 + i * 0.75;
      tunnelGroup.add(tMesh);
      tunnelRings.push(tMesh);
    }
    tunnelGroup.visible = false;
    scene.add(tunnelGroup);

    // 6. Interactive Route DNA Nodes & Curved Signal Arcs on the Globe
    const nodeMeshes: Record<NodeKey, THREE.Mesh> = {} as Record<
      NodeKey,
      THREE.Mesh
    >;
    const nodeHalos: Record<NodeKey, THREE.Mesh> = {} as Record<
      NodeKey,
      THREE.Mesh
    >;
    const clickableObjects: THREE.Object3D[] = [];
    const arcPulses: {
      curve: THREE.QuadraticBezierCurve3;
      pulseMesh: THREE.Mesh;
      offset: number;
    }[] = [];

    const targetPos = latLonToVector3(
      NODE_SPHERICAL_COORDS.target.lat,
      NODE_SPHERICAL_COORDS.target.lon,
      1.6
    );

    (Object.keys(NODE_SPHERICAL_COORDS) as NodeKey[]).forEach((key, idx) => {
      const coords = NODE_SPHERICAL_COORDS[key];
      const pos = latLonToVector3(coords.lat, coords.lon, 1.6);

      const sphereGeo = new THREE.SphereGeometry(key === "target" ? 0.075 : 0.06, 20, 20);
      const sphereMat = new THREE.MeshBasicMaterial({ color: 0x22d3ee });
      const mesh = new THREE.Mesh(sphereGeo, sphereMat);
      mesh.position.copy(pos);
      mesh.userData = { nodeKey: key };
      worldGroup.add(mesh);
      nodeMeshes[key] = mesh;
      clickableObjects.push(mesh);

      const haloGeo = new THREE.RingGeometry(0.085, 0.125, 32);
      const haloMat = new THREE.MeshBasicMaterial({
        color: 0x22d3ee,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.75,
      });
      const halo = new THREE.Mesh(haloGeo, haloMat);
      halo.position.copy(pos);
      halo.lookAt(new THREE.Vector3(0, 0, 0));
      worldGroup.add(halo);
      nodeHalos[key] = halo;

      // Connect target node to every related DNA node via curved signal arc
      if (key !== "target") {
        const mid = targetPos
          .clone()
          .add(pos)
          .multiplyScalar(0.5)
          .normalize()
          .multiplyScalar(2.05);
        const curve = new THREE.QuadraticBezierCurve3(targetPos, mid, pos);
        const arcPoints = curve.getPoints(36);
        const arcGeo = new THREE.BufferGeometry().setFromPoints(arcPoints);
        const arcMat = new THREE.LineBasicMaterial({
          color: key === "candidate" ? 0x22d3ee : 0x475569,
          transparent: true,
          opacity: 0.65,
        });
        const arcLine = new THREE.Line(arcGeo, arcMat);
        worldGroup.add(arcLine);

        const pGeo = new THREE.SphereGeometry(0.026, 10, 10);
        const pMat = new THREE.MeshBasicMaterial({
          color: key === "candidate" ? 0x22d3ee : 0xf59e0b,
        });
        const pulseMesh = new THREE.Mesh(pGeo, pMat);
        worldGroup.add(pulseMesh);
        arcPulses.push({ curve, pulseMesh, offset: idx * 0.23 });
      }
    });

    // Mouse & Touch Orbit + Raycast Click Interaction
    let isDragging = false;
    let dragDistance = 0;
    let prevPointer = { x: 0, y: 0 };
    const raycaster = new THREE.Raycaster();
    const pointerNdc = new THREE.Vector2();

    const handlePointerDown = (e: PointerEvent) => {
      isDragging = true;
      dragDistance = 0;
      prevPointer = { x: e.clientX, y: e.clientY };
    };

    const handlePointerMove = (e: PointerEvent) => {
      if (!isDragging) return;
      const dx = e.clientX - prevPointer.x;
      const dy = e.clientY - prevPointer.y;
      dragDistance += Math.hypot(dx, dy);
      prevPointer = { x: e.clientX, y: e.clientY };

      targetRotRef.current.y += dx * 0.0065;
      targetRotRef.current.x = Math.max(
        -1.1,
        Math.min(1.1, targetRotRef.current.x + dy * 0.0065)
      );
    };

    const handlePointerUp = (e: PointerEvent) => {
      const wasClick = isDragging && dragDistance < 6;
      isDragging = false;

      if (wasClick && viewModeRef.current === "globe") {
        const rect = renderer.domElement.getBoundingClientRect();
        pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
        pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
        raycaster.setFromCamera(pointerNdc, camera);
        const hits = raycaster.intersectObjects(clickableObjects, false);
        if (hits.length > 0) {
          const hitKey = hits[0].object.userData?.nodeKey as NodeKey | undefined;
          if (hitKey) {
            onSelectNodeRef.current(hitKey);
          }
        }
      }
    };

    const handleWheel = (e: WheelEvent) => {
      e.preventDefault();
      zoomRef.current = Math.max(
        2.9,
        Math.min(6.4, zoomRef.current + e.deltaY * 0.0025)
      );
    };

    const domElem = renderer.domElement;
    domElem.addEventListener("pointerdown", handlePointerDown);
    window.addEventListener("pointermove", handlePointerMove);
    window.addEventListener("pointerup", handlePointerUp);
    domElem.addEventListener("wheel", handleWheel, { passive: false });

    // Responsive Resize Observer
    const resizeObserver = new ResizeObserver(() => {
      if (!container) return;
      const w = container.clientWidth || 640;
      const h = container.clientHeight || 420;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    });
    resizeObserver.observe(container);

    // Animation Loop
    let animFrameId = 0;
    const clock = new THREE.Clock();

    const animate = () => {
      animFrameId = requestAnimationFrame(animate);
      const elapsed = clock.getElapsedTime();

      const inTunnel = viewModeRef.current === "tunnel";
      worldGroup.visible = !inTunnel;
      tunnelGroup.visible = inTunnel;

      // Smooth camera zoom
      camera.position.z += (zoomRef.current - camera.position.z) * 0.08;

      if (!inTunnel) {
        if (autoRotateRef.current && !isDragging) {
          targetRotRef.current.y += investigatingRef.current ? 0.009 : 0.0028;
        }
        worldGroup.rotation.y +=
          (targetRotRef.current.y - worldGroup.rotation.y) * 0.08;
        worldGroup.rotation.x +=
          (targetRotRef.current.x - worldGroup.rotation.x) * 0.08;

        scannerArc.rotation.z = elapsed * (investigatingRef.current ? 2.4 : 0.9);

        // Update node colors and pulse halos
        const currentNodes = nodesRef.current;
        (Object.keys(nodeMeshes) as NodeKey[]).forEach((key) => {
          const info = currentNodes.find((n) => n.id === key);
          const mesh = nodeMeshes[key];
          const halo = nodeHalos[key];
          const mat = mesh.material as THREE.MeshBasicMaterial;
          const haloMat = halo.material as THREE.MeshBasicMaterial;

          let hex = 0x64748b;
          if (info?.status === "broken") {
            hex = isRecoveredRef.current ? 0x22d3ee : 0xf43f5e;
          } else if (info?.status === "recovered") {
            hex = 0x22d3ee;
          } else if (info?.status === "archive") {
            hex = 0xf59e0b;
          }

          mat.color.setHex(hex);
          haloMat.color.setHex(hex);

          const isSelected = selectedNodeRef.current === key;
          const pulseScale = isSelected
            ? 1.35 + Math.sin(elapsed * 5) * 0.2
            : 1.0 + Math.sin(elapsed * 2.5) * 0.08;
          halo.scale.set(pulseScale, pulseScale, 1);
          haloMat.opacity = isSelected ? 0.95 : 0.5;
        });

        // Move signal packets along arcs
        arcPulses.forEach(({ curve, pulseMesh, offset }) => {
          const speed = investigatingRef.current ? 0.55 : 0.22;
          const t = (elapsed * speed + offset) % 1;
          pulseMesh.position.copy(curve.getPoint(t));
        });
      } else {
        // Animate Lost Signal Tunnel
        tunnelRings.forEach((ring, idx) => {
          ring.position.z += investigatingRef.current ? 0.09 : 0.035;
          if (ring.position.z > 4.2) {
            ring.position.z = -6.3;
          }
          ring.rotation.z = elapsed * 0.4 + idx * 0.2;
        });
      }

      renderer.render(scene, camera);
    };

    animate();

    return () => {
      cancelAnimationFrame(animFrameId);
      resizeObserver.disconnect();
      domElem.removeEventListener("pointerdown", handlePointerDown);
      window.removeEventListener("pointermove", handlePointerMove);
      window.removeEventListener("pointerup", handlePointerUp);
      domElem.removeEventListener("wheel", handleWheel);
      renderer.dispose();
    };
  }, []);

  if (!webglSupported) {
    return (
      <div className="flex h-[380px] flex-col items-center justify-center rounded-xl border border-[#1E2430] bg-[#0B0E14] p-6 text-center">
        <p className="font-mono text-xs uppercase tracking-wider text-amber-400">
          WebGL Context Unavailable on This Device
        </p>
        <p className="mt-2 max-w-md text-xs text-zinc-400">
          Select any Route DNA node below to inspect live HTTP telemetry and
          recovery paths.
        </p>
      </div>
    );
  }

  return (
    <div className="relative overflow-hidden rounded-xl border border-[#1E2430] bg-[#07090E]">
      {/* Top Viewport Controls */}
      <div className="pointer-events-none absolute inset-x-0 top-0 z-10 flex flex-wrap items-center justify-between gap-2 p-3">
        <div className="pointer-events-auto inline-flex rounded-lg border border-[#1E2430] bg-[#0B0E14]/90 p-0.5 font-mono text-[11px]">
          <button
            type="button"
            onClick={() => setViewMode("globe")}
            className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 transition ${
              viewMode === "globe"
                ? "bg-cyan-500/20 text-cyan-300"
                : "text-zinc-400 hover:text-white"
            }`}
          >
            <Globe className="h-3 w-3" />
            Network Globe
          </button>
          <button
            type="button"
            onClick={() => setViewMode("tunnel")}
            className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 transition ${
              viewMode === "tunnel"
                ? "bg-amber-500/20 text-amber-300"
                : "text-zinc-400 hover:text-white"
            }`}
          >
            <Activity className="h-3 w-3" />
            Signal Tunnel
          </button>
        </div>

        <div className="pointer-events-auto flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setAutoRotate((r) => !r)}
            className="inline-flex items-center gap-1 rounded-lg border border-[#1E2430] bg-[#0B0E14]/90 px-2.5 py-1 font-mono text-[11px] text-zinc-300 transition hover:border-cyan-500/40"
          >
            <Sparkles className="h-3 w-3 text-cyan-400" />
            {autoRotate ? "Auto-Scan: On" : "Auto-Scan: Off"}
          </button>

          <button
            type="button"
            onClick={() => {
              targetRotRef.current = { x: 0.22, y: -0.35 };
              zoomRef.current = 4.6;
            }}
            title="Reset 3D camera"
            className="inline-flex items-center rounded-lg border border-[#1E2430] bg-[#0B0E14]/90 p-1.5 text-zinc-400 transition hover:text-white"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* WebGL Canvas Container */}
      <div
        ref={containerRef}
        className="h-[360px] w-full cursor-grab active:cursor-grabbing sm:h-[430px]"
      />

      {/* Bottom Interactive Node Selector Strip (Syncs with 3D Raycast Clicks) */}
      <div className="border-t border-[#1E2430] bg-[#0B0E14]/95 px-3 py-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="font-mono text-[10px] uppercase tracking-wider text-zinc-500">
            Drag to rotate · Scroll to zoom · Tap a 3D node:
          </span>

          <div className="flex flex-wrap gap-1.5">
            {nodes.map((node) => {
              const active = selectedNode === node.id;
              const dotColor =
                node.status === "broken"
                  ? isRecovered
                    ? "bg-cyan-400"
                    : "bg-rose-500"
                  : node.status === "recovered"
                  ? "bg-cyan-400"
                  : node.status === "archive"
                  ? "bg-amber-400"
                  : "bg-zinc-500";

              return (
                <button
                  key={node.id}
                  type="button"
                  onClick={() => onSelectNode(node.id)}
                  className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 font-mono text-[11px] transition ${
                    active
                      ? "border-cyan-400/60 bg-cyan-500/15 text-white"
                      : "border-[#1E2430] bg-[#11151E] text-zinc-400 hover:text-zinc-200"
                  }`}
                >
                  <span className={`h-1.5 w-1.5 rounded-full ${dotColor}`} />
                  {node.tag}
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
