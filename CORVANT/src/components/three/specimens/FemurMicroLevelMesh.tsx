"use client";

import React, { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import type { Group } from "three";
import { prefersReducedMotion } from "@/lib/assets/webgl-support";
import {
  createBonePBRMaps,
  createMembranePBRMaps,
  createTissuePBRMaps,
} from "@/lib/assets/procedural-pbr-textures";

export function FemurMicroLevelMesh({
  mode,
}: {
  mode: "osteon" | "cells" | "matrix";
}) {
  const ref = useRef<Group | null>(null);
  const bonePbr = useMemo(() => createBonePBRMaps(), []);
  const memPbr = useMemo(() => createMembranePBRMaps(), []);
  const tissuePbr = useMemo(() => createTissuePBRMaps(), []);

  useFrame((_, delta) => {
    if (!ref.current || prefersReducedMotion()) return;
    ref.current.rotation.y += delta * 0.16;
  });

  if (mode === "osteon") {
    return (
      <group ref={ref} rotation={[0.25, 0, 0]} name="osteon-specimen">
        {/* Central Haversian Canal + vessels */}
        <mesh>
          <cylinderGeometry args={[0.042, 0.042, 0.58, 24]} />
          <meshPhysicalMaterial
            color="#c8353b"
            emissive="#6f1419"
            emissiveIntensity={0.32}
            roughness={0.32}
            clearcoat={0.45}
            bumpMap={tissuePbr.bumpMap}
            bumpScale={0.004}
          />
        </mesh>
        <mesh position={[0.016, 0, 0.015]}>
          <cylinderGeometry args={[0.013, 0.013, 0.6, 16]} />
          <meshPhysicalMaterial color="#2f6ee0" roughness={0.28} clearcoat={0.5} />
        </mesh>
        {/* Concentric stepped mineralized lamellae */}
        {[0.085, 0.13, 0.175, 0.22, 0.265].map((r, i) => (
          <mesh key={`lam-${i}`} position={[0, -0.05 + i * 0.025, 0]}>
            <cylinderGeometry args={[r, r, 0.44 - i * 0.04, 48, 1, true]} />
            <meshPhysicalMaterial
              color={i % 2 === 0 ? "#e6dfd0" : "#cfc4ac"}
              transparent
              opacity={0.76 - i * 0.06}
              roughness={0.52}
              bumpMap={bonePbr.bumpMap}
              bumpScale={0.008}
              roughnessMap={bonePbr.roughnessMap}
              side={2}
            />
          </mesh>
        ))}
        {/* Volkmann's transverse canal */}
        <mesh rotation={[0, 0, Math.PI / 2]} position={[0.14, 0, 0]}>
          <cylinderGeometry args={[0.018, 0.018, 0.3, 16]} />
          <meshPhysicalMaterial color="#d93842" roughness={0.3} clearcoat={0.4} />
        </mesh>
      </group>
    );
  }

  if (mode === "cells") {
    return (
      <group ref={ref} name="bone-cells-specimen">
        {/* Osteocyte (central stellate cell inside lacuna) */}
        <group position={[0, 0.04, 0]}>
          <mesh scale={[1.2, 0.72, 0.9]}>
            <sphereGeometry args={[0.095, 32, 24]} />
            <meshPhysicalMaterial
              color="#22b8cf"
              emissive="#0c6070"
              emissiveIntensity={0.28}
              roughness={0.28}
              clearcoat={0.55}
              sheen={0.35}
              bumpMap={memPbr.bumpMap}
              bumpScale={0.006}
            />
          </mesh>
          <mesh scale={[0.52, 0.45, 0.45]}>
            <sphereGeometry args={[0.08, 20, 16]} />
            <meshPhysicalMaterial color="#0b4f6c" roughness={0.35} />
          </mesh>
          {[0, 1, 2, 3, 4, 5, 6, 7].map((idx) => (
            <mesh
              key={`dend-${idx}`}
              rotation={[idx * 0.45, idx * 0.785, Math.PI / 2]}
              position={[
                Math.cos(idx * 0.785) * 0.14,
                Math.sin(idx * 1.1) * 0.045,
                Math.sin(idx * 0.785) * 0.14,
              ]}
            >
              <cylinderGeometry args={[0.009, 0.004, 0.19, 10]} />
              <meshPhysicalMaterial color="#67e8f9" roughness={0.3} clearcoat={0.4} />
            </mesh>
          ))}
        </group>

        {/* Osteoblast (plump organic bone-forming cell) */}
        <group position={[-0.3, -0.05, 0.08]}>
          <mesh scale={[1.05, 0.92, 0.98]}>
            <sphereGeometry args={[0.082, 28, 22]} />
            <meshPhysicalMaterial
              color="#14b8a6"
              roughness={0.32}
              clearcoat={0.5}
              bumpMap={memPbr.bumpMap}
              bumpScale={0.005}
            />
          </mesh>
          <mesh position={[0, 0.01, 0.03]}>
            <sphereGeometry args={[0.032, 16, 14]} />
            <meshPhysicalMaterial color="#0f4c5c" roughness={0.35} />
          </mesh>
        </group>

        {/* Osteoclast (large multinucleated resorbing cell) */}
        <group position={[0.3, -0.06, 0.04]}>
          <mesh scale={[1.3, 0.95, 1.0]}>
            <sphereGeometry args={[0.11, 32, 24]} />
            <meshPhysicalMaterial
              color="#e89830"
              roughness={0.38}
              clearcoat={0.4}
              bumpMap={memPbr.bumpMap}
              bumpScale={0.007}
            />
          </mesh>
          {[-0.042, 0.0, 0.042, 0.015].map((x, i) => (
            <mesh key={`nuc-${i}`} position={[x, i === 3 ? -0.03 : 0.02, 0.065]}>
              <sphereGeometry args={[0.025, 16, 14]} />
              <meshPhysicalMaterial color="#6e300a" roughness={0.35} />
            </mesh>
          ))}
        </group>
      </group>
    );
  }

  // Hydroxyapatite + Type I Collagen Matrix
  return (
    <group ref={ref} name="bone-matrix-specimen">
      {[0, 1, 2].map((s) => (
        <mesh
          key={`col-${s}`}
          position={[(s - 1) * 0.075, 0, Math.sin(s * 2) * 0.04]}
          rotation={[0, 0, Math.PI / 2]}
        >
          <cylinderGeometry args={[0.028, 0.028, 0.72, 24]} />
          <meshPhysicalMaterial
            color="#e6dfd0"
            roughness={0.48}
            bumpMap={bonePbr.bumpMap}
            bumpScale={0.008}
            roughnessMap={bonePbr.roughnessMap}
          />
        </mesh>
      ))}
      {Array.from({ length: 12 }).map((_, i) => (
        <mesh
          key={`ha-${i}`}
          position={[
            -0.28 + (i % 6) * 0.11,
            i < 6 ? 0.07 : -0.07,
            ((i % 3) - 1) * 0.06,
          ]}
          rotation={[0.2, i * 0.4, 0.15]}
        >
          <cylinderGeometry args={[0.034, 0.034, 0.022, 6]} />
          <meshPhysicalMaterial
            color="#38bdf8"
            emissive="#0369a1"
            emissiveIntensity={0.28}
            metalness={0.38}
            roughness={0.18}
            clearcoat={0.75}
          />
        </mesh>
      ))}
    </group>
  );
}
