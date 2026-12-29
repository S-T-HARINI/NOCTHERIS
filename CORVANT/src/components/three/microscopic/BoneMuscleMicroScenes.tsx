"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { prefersReducedMotion } from "@/lib/assets/webgl-support";
import { loadGLTFAsset } from "@/lib/assets/gltf-loader";
import { getZAnatomyObjectName } from "@/lib/assets/zanatomy-alignment";
import { ZANATOMY_MODEL_URLS } from "@/lib/assets/zanatomy-mapper";
import {
  createBonePBRMaps,
  createMusclePBRMaps,
} from "@/lib/assets/procedural-pbr-textures";
import { FemurDetailedMesh } from "@/components/three/specimens/FemurDetailedMesh";
import { FemurMicroLevelMesh } from "@/components/three/specimens/FemurMicroLevelMesh";

function RealMacroFemur() {
  const [group, setGroup] = useState<THREE.Group | null>(null);

  useEffect(() => {
    let active = true;
    loadGLTFAsset(ZANATOMY_MODEL_URLS.skeletal).then((gltf) => {
      if (!active || !gltf) return;
      gltf.scene.updateMatrixWorld(true);
      let femurMesh: THREE.Mesh | null = null;
      gltf.scene.traverse((obj) => {
        if (femurMesh || !(obj instanceof THREE.Mesh)) return;
        const l = getZAnatomyObjectName(obj).toLowerCase();
        if (l === "femur.r") femurMesh = obj;
      });
      if (!femurMesh) return;
      const src = femurMesh as THREE.Mesh;
      const bonePbr = createBonePBRMaps();
      const clone = src.clone(false);
      clone.geometry = src.geometry;
      src.matrixWorld.decompose(clone.position, clone.quaternion, clone.scale);
      clone.material = new THREE.MeshStandardMaterial({
        color: "#e8e0cc",
        roughness: 0.5,
        bumpMap: bonePbr.bumpMap,
        bumpScale: 0.004,
        side: THREE.DoubleSide,
      });

      const container = new THREE.Group();
      container.add(clone);
      const box = new THREE.Box3().setFromObject(container);
      const center = new THREE.Vector3();
      const size = new THREE.Vector3();
      box.getCenter(center);
      box.getSize(size);
      const s = 0.72 / Math.max(0.001, size.x, size.y, size.z);
      const wrapper = new THREE.Group();
      container.position.set(-center.x, -center.y, -center.z);
      wrapper.add(container);
      wrapper.scale.setScalar(s);
      setGroup(wrapper);
    });
    return () => {
      active = false;
    };
  }, []);

  if (!group) return <FemurDetailedMesh crossSection />;
  return <primitive object={group} />;
}

export function BoneMicroScene({ sceneKey }: { sceneKey: string }) {
  if (sceneKey === "bone-macro") return <RealMacroFemur />;
  if (sceneKey === "bone-osteon") return <FemurMicroLevelMesh mode="osteon" />;
  if (sceneKey === "bone-cells") return <FemurMicroLevelMesh mode="cells" />;
  return <FemurMicroLevelMesh mode="matrix" />;
}

export function MuscleMicroScene({ sceneKey }: { sceneKey: string }) {
  const ref = useRef<THREE.Group | null>(null);
  const musclePbr = useMemo(() => createMusclePBRMaps(), []);

  useFrame(({ clock }) => {
    if (!ref.current || prefersReducedMotion()) return;
    if (sceneKey === "muscle-sarcomere") {
      ref.current.rotation.y = Math.sin(clock.elapsedTime * 0.4) * 0.2;
    } else {
      ref.current.rotation.y += 0.004;
    }
  });

  if (sceneKey === "muscle-fascicle") {
    return (
      <group ref={ref} rotation={[0.35, 0, Math.PI / 2]}>
        {/* Perimysium collagen sheath */}
        <mesh>
          <cylinderGeometry args={[0.24, 0.24, 0.52, 36, 1, true]} />
          <meshPhysicalMaterial
            color="#e8e2d4"
            transparent
            opacity={0.32}
            roughness={0.35}
            clearcoat={0.45}
            side={THREE.DoubleSide}
          />
        </mesh>
        {[
          [0, 0],
          [0.11, 0],
          [-0.11, 0],
          [0.055, 0.095],
          [-0.055, 0.095],
          [0.055, -0.095],
          [-0.055, -0.095],
        ].map(([x, z], i) => (
          <mesh key={`fas-${i}`} position={[x, 0, z]}>
            <cylinderGeometry args={[0.048, 0.048, 0.56, 24]} />
            <meshPhysicalMaterial
              color="#b33d42"
              roughness={0.38}
              clearcoat={0.35}
              bumpMap={musclePbr.bumpMap}
              bumpScale={0.008}
              roughnessMap={musclePbr.roughnessMap}
            />
          </mesh>
        ))}
      </group>
    );
  }

  if (sceneKey === "muscle-fiber") {
    return (
      <group ref={ref} rotation={[0.25, 0, Math.PI / 2]}>
        {/* Sarcolemma membrane */}
        <mesh>
          <cylinderGeometry args={[0.18, 0.18, 0.62, 36, 1, true]} />
          <meshPhysicalMaterial
            color="#f5a6b0"
            transparent
            opacity={0.28}
            roughness={0.28}
            clearcoat={0.55}
            side={THREE.DoubleSide}
          />
        </mesh>
        {[
          [0, 0],
          [0.085, 0],
          [-0.085, 0],
          [0, 0.085],
          [0, -0.085],
        ].map(([x, z], i) => (
          <mesh key={`myo-${i}`} position={[x, 0, z]}>
            <cylinderGeometry args={[0.032, 0.032, 0.66, 20]} />
            <meshPhysicalMaterial
              color="#cc2e36"
              roughness={0.34}
              clearcoat={0.42}
              bumpMap={musclePbr.bumpMap}
              bumpScale={0.007}
            />
          </mesh>
        ))}
      </group>
    );
  }

  // Sarcomere
  return (
    <group ref={ref}>
      <mesh position={[-0.38, 0, 0]} rotation={[0, Math.PI / 2, 0]}>
        <cylinderGeometry args={[0.22, 0.22, 0.025, 32]} />
        <meshPhysicalMaterial
          color="#38bdf8"
          roughness={0.32}
          clearcoat={0.5}
          bumpMap={musclePbr.bumpMap}
          bumpScale={0.005}
        />
      </mesh>
      <mesh position={[0.38, 0, 0]} rotation={[0, Math.PI / 2, 0]}>
        <cylinderGeometry args={[0.22, 0.22, 0.025, 32]} />
        <meshPhysicalMaterial
          color="#38bdf8"
          roughness={0.32}
          clearcoat={0.5}
          bumpMap={musclePbr.bumpMap}
          bumpScale={0.005}
        />
      </mesh>
      {[-0.12, -0.04, 0.04, 0.12].map((y, i) => (
        <React.Fragment key={`act-${i}`}>
          <mesh position={[-0.22, y, 0]} rotation={[0, 0, Math.PI / 2]}>
            <cylinderGeometry args={[0.01, 0.01, 0.3, 16]} />
            <meshPhysicalMaterial color="#f5e6c8" roughness={0.34} clearcoat={0.35} />
          </mesh>
          <mesh position={[0.22, y, 0]} rotation={[0, 0, Math.PI / 2]}>
            <cylinderGeometry args={[0.01, 0.01, 0.3, 16]} />
            <meshPhysicalMaterial color="#f5e6c8" roughness={0.34} clearcoat={0.35} />
          </mesh>
        </React.Fragment>
      ))}
      {[-0.08, 0, 0.08].map((y, i) => (
        <mesh key={`myos-${i}`} position={[0, y, 0]} rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[0.022, 0.022, 0.42, 20]} />
          <meshPhysicalMaterial
            color="#c8353b"
            roughness={0.3}
            clearcoat={0.5}
            bumpMap={musclePbr.bumpMap}
            bumpScale={0.005}
          />
        </mesh>
      ))}
    </group>
  );
}
