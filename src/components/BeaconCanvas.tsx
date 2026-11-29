"use client";

import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";

interface BeaconCanvasProps {
  onPulse?: () => void;
}

export function BeaconCanvas({ onPulse }: BeaconCanvasProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [pulseCount, setPulseCount] = useState(0);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const width = container.clientWidth || 360;
    const height = container.clientHeight || 280;

    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(0x020617, 0.06);

    const camera = new THREE.PerspectiveCamera(45, width / height, 0.1, 100);
    camera.position.set(0, 0.35, 5.2);

    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: true,
      powerPreference: "high-performance",
    });
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.1;
    container.appendChild(renderer.domElement);

    const ambient = new THREE.AmbientLight(0x94a3b8, 0.75);
    scene.add(ambient);

    const keyLight = new THREE.DirectionalLight(0xf8fafc, 2.2);
    keyLight.position.set(4, 5, 4);
    scene.add(keyLight);

    const rimLight = new THREE.PointLight(0x38bdf8, 4.5, 14);
    rimLight.position.set(-3.5, -2, 2.5);
    scene.add(rimLight);

    const beaconGroup = new THREE.Group();
    scene.add(beaconGroup);

    const coreGeo = new THREE.OctahedronGeometry(0.85, 0);
    const coreMat = new THREE.MeshStandardMaterial({
      color: 0xf97316,
      emissive: 0xea580c,
      emissiveIntensity: 0.65,
      roughness: 0.25,
      metalness: 0.7,
    });
    const coreMesh = new THREE.Mesh(coreGeo, coreMat);
    beaconGroup.add(coreMesh);

    const cageGeo = new THREE.IcosahedronGeometry(1.08, 1);
    const cageMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      wireframe: true,
      transparent: true,
      opacity: 0.35,
    });
    const cageMesh = new THREE.Mesh(cageGeo, cageMat);
    beaconGroup.add(cageMesh);

    const outerRingGeo = new THREE.TorusGeometry(1.65, 0.035, 16, 100);
    const ringMat = new THREE.MeshStandardMaterial({
      color: 0xe2e8f0,
      metalness: 0.85,
      roughness: 0.2,
    });
    const outerRing = new THREE.Mesh(outerRingGeo, ringMat);
    outerRing.rotation.x = Math.PI / 3;
    beaconGroup.add(outerRing);

    const innerRingGeo = new THREE.TorusGeometry(1.32, 0.025, 16, 80);
    const innerRing = new THREE.Mesh(innerRingGeo, ringMat);
    innerRing.rotation.y = Math.PI / 4;
    beaconGroup.add(innerRing);

    const composer = new EffectComposer(renderer);
    composer.addPass(new RenderPass(scene, camera));
    const bloomPass = new UnrealBloomPass(
      new THREE.Vector2(width, height),
      prefersReducedMotion ? 0.15 : 0.55,
      0.4,
      0.82
    );
    composer.addPass(bloomPass);

    const pointer = new THREE.Vector2();
    const raycaster = new THREE.Raycaster();
    let targetRotX = 0;
    let targetRotY = 0;
    let boostTimer = 0;

    const triggerPulse = () => {
      boostTimer = 1.0;
      setPulseCount((c) => c + 1);
      onPulse?.();
    };

    const handlePointerMove = (e: PointerEvent) => {
      const rect = renderer.domElement.getBoundingClientRect();
      const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      const ny = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      pointer.set(nx, ny);
      targetRotY = nx * 0.6;
      targetRotX = ny * 0.4;
    };

    const handleClick = (e: MouseEvent) => {
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects([coreMesh, cageMesh, outerRing, innerRing]);
      if (hits.length > 0) {
        triggerPulse();
      }
    };

    renderer.domElement.addEventListener("pointermove", handlePointerMove);
    renderer.domElement.addEventListener("click", handleClick);

    const handleResize = () => {
      if (!container) return;
      const w = container.clientWidth || 360;
      const h = container.clientHeight || 280;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      composer.setSize(w, h);
    };
    window.addEventListener("resize", handleResize);

    let animId = 0;
    const clock = new THREE.Clock();

    const animate = () => {
      animId = requestAnimationFrame(animate);
      const delta = clock.getDelta();
      const elapsed = clock.getElapsedTime();

      if (!prefersReducedMotion) {
        coreMesh.rotation.y += delta * 0.65;
        coreMesh.rotation.x += delta * 0.25;
        cageMesh.rotation.y -= delta * 0.35;
        outerRing.rotation.z += delta * 0.4;
        innerRing.rotation.x -= delta * 0.5;
        beaconGroup.position.y = Math.sin(elapsed * 1.6) * 0.08;
      }

      beaconGroup.rotation.y += (targetRotY - beaconGroup.rotation.y) * 0.08;
      beaconGroup.rotation.x += (targetRotX - beaconGroup.rotation.x) * 0.08;

      if (boostTimer > 0) {
        boostTimer = Math.max(0, boostTimer - delta * 2.2);
        const scale = 1 + Math.sin(boostTimer * Math.PI) * 0.22;
        coreMesh.scale.setScalar(scale);
        coreMat.emissiveIntensity = 0.65 + boostTimer * 1.4;
      } else {
        coreMesh.scale.setScalar(1);
        coreMat.emissiveIntensity = 0.65;
      }

      composer.render();
    };

    animate();

    return () => {
      cancelAnimationFrame(animId);
      window.removeEventListener("resize", handleResize);
      renderer.domElement.removeEventListener("pointermove", handlePointerMove);
      renderer.domElement.removeEventListener("click", handleClick);
      composer.dispose();
      coreGeo.dispose();
      coreMat.dispose();
      cageGeo.dispose();
      cageMat.dispose();
      outerRingGeo.dispose();
      ringMat.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [onPulse]);

  return (
    <div className="relative rounded-2xl border border-slate-800 bg-slate-950/90 p-3 shadow-xl">
      <div
        ref={containerRef}
        role="img"
        aria-label="Interactive 3D Lost Route Beacon. Tap or press Pulse Beacon to emit a signal."
        className="h-64 w-full cursor-pointer sm:h-72"
      />
      <div className="mt-2 flex items-center justify-between border-t border-slate-800/80 pt-2 text-xs text-slate-400">
        <span>Sector 0x194 Beacon · Pulses: {pulseCount}</span>
        <button
          type="button"
          onClick={() => {
            setPulseCount((c) => c + 1);
            onPulse?.();
          }}
          className="rounded-md border border-slate-700 bg-slate-900 px-2.5 py-1 font-medium text-slate-200 hover:border-sky-400 hover:text-sky-300"
        >
          Pulse Beacon
        </button>
      </div>
    </div>
  );
}
