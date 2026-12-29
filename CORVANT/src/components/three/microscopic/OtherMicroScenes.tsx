"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { prefersReducedMotion } from "@/lib/assets/webgl-support";
import { loadGLTFAsset } from "@/lib/assets/gltf-loader";
import { getZAnatomyObjectName } from "@/lib/assets/zanatomy-alignment";
import { ZANATOMY_MODEL_URLS } from "@/lib/assets/zanatomy-mapper";
import {
  createMembranePBRMaps,
  createTissuePBRMaps,
} from "@/lib/assets/procedural-pbr-textures";
import { AlveolusMesh, SkinBlockMesh } from "@/components/three/specimens/OrgansGlandsMeshes";
import { NeuronMesh } from "@/components/three/specimens/MuscularNervousMeshes";

export function NervousMicroScene({ sceneKey }: { sceneKey: string }) {
  const ref = useRef<THREE.Group | null>(null);
  const memPbr = useMemo(() => createMembranePBRMaps(), []);

  useFrame(() => {
    if (!ref.current || prefersReducedMotion()) return;
    ref.current.rotation.y += 0.004;
  });

  if (sceneKey === "nerve-fascicle") {
    return (
      <group ref={ref} rotation={[0.35, 0, Math.PI / 2]}>
        <mesh>
          <cylinderGeometry args={[0.22, 0.22, 0.5, 36, 1, true]} />
          <meshPhysicalMaterial
            color="#fde68a"
            transparent
            opacity={0.32}
            roughness={0.3}
            clearcoat={0.5}
            side={THREE.DoubleSide}
          />
        </mesh>
        {[
          [0, 0],
          [0.095, 0.05],
          [-0.095, 0.05],
          [0, -0.1],
        ].map(([x, z], i) => (
          <mesh key={`nf-${i}`} position={[x, 0, z]}>
            <cylinderGeometry args={[0.052, 0.052, 0.54, 24]} />
            <meshPhysicalMaterial
              color="#eab308"
              roughness={0.34}
              clearcoat={0.45}
              bumpMap={memPbr.bumpMap}
              bumpScale={0.006}
            />
          </mesh>
        ))}
      </group>
    );
  }
  return <NeuronMesh />;
}

export function SkinMicroScene({ sceneKey }: { sceneKey: string }) {
  const ref = useRef<THREE.Group | null>(null);
  const memPbr = useMemo(() => createMembranePBRMaps(), []);
  const tissuePbr = useMemo(() => createTissuePBRMaps(), []);

  useFrame((_, delta) => {
    if (!ref.current || prefersReducedMotion()) return;
    ref.current.rotation.y += delta * 0.14;
  });

  if (sceneKey === "skin-layers") return <SkinBlockMesh />;

  // Representative keratinocyte & organelles with wet organic PBR materials
  return (
    <group ref={ref}>
      <mesh>
        <sphereGeometry args={[0.26, 36, 28]} />
        <meshPhysicalMaterial
          color="#d4b18e"
          transparent
          opacity={0.28}
          roughness={0.22}
          clearcoat={0.7}
          bumpMap={memPbr.bumpMap}
          bumpScale={0.006}
        />
      </mesh>
      {/* Nucleus */}
      <mesh position={[0, 0.02, 0]}>
        <sphereGeometry args={[0.1, 28, 22]} />
        <meshPhysicalMaterial
          color="#5b5fe0"
          roughness={0.32}
          clearcoat={0.45}
          bumpMap={tissuePbr.bumpMap}
          bumpScale={0.006}
        />
      </mesh>
      {/* Mitochondria */}
      {[
        [0.14, -0.06, 0.08],
        [-0.14, 0.07, 0.07],
        [0.06, 0.13, -0.09],
      ].map((pos, i) => (
        <mesh key={`mito-${i}`} position={pos as [number, number, number]} rotation={[0.5, 0.8, 0.3]}>
          <capsuleGeometry args={[0.022, 0.055, 12, 18]} />
          <meshPhysicalMaterial
            color="#f59e0b"
            roughness={0.32}
            clearcoat={0.4}
            bumpMap={memPbr.bumpMap}
            bumpScale={0.004}
          />
        </mesh>
      ))}
      {/* Golgi */}
      <mesh position={[-0.08, -0.1, 0.06]} scale={[1.4, 0.5, 0.6]}>
        <sphereGeometry args={[0.06, 22, 18]} />
        <meshPhysicalMaterial color="#14b8a6" roughness={0.3} clearcoat={0.45} />
      </mesh>
    </group>
  );
}

/** Real Z-Anatomy Trachea + Full 18+ Segmental Bronchial Tree for Respiratory Micro Chain */
function RealBronchialTreeMicro() {
  const [group, setGroup] = useState<THREE.Group | null>(null);

  useEffect(() => {
    let active = true;
    loadGLTFAsset(ZANATOMY_MODEL_URLS.visceral).then((gltf) => {
      if (!active || !gltf) return;
      gltf.scene.updateMatrixWorld(true);
      const container = new THREE.Group();
      const tissue = createTissuePBRMaps();

      gltf.scene.traverse((obj) => {
        if (!(obj instanceof THREE.Mesh)) return;
        const l = getZAnatomyObjectName(obj).toLowerCase();
        if (!(l.includes("bronch") || l.includes("trachea") || l.includes("larynx"))) return;
        const clone = obj.clone(false);
        clone.geometry = obj.geometry;
        obj.matrixWorld.decompose(clone.position, clone.quaternion, clone.scale);
        clone.material = new THREE.MeshStandardMaterial({
          color: "#bee0f2",
          roughness: 0.34,
          metalness: 0.05,
          bumpMap: tissue.bumpMap,
          bumpScale: 0.002,
          emissive: "#4ba6d1",
          emissiveIntensity: 0.14,
          side: THREE.DoubleSide,
        });
        container.add(clone);
      });

      if (container.children.length === 0) return;
      const box = new THREE.Box3().setFromObject(container);
      const center = new THREE.Vector3();
      const size = new THREE.Vector3();
      box.getCenter(center);
      box.getSize(size);
      const s = 0.68 / Math.max(0.001, size.x, size.y, size.z);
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

  if (!group) return null;
  return <primitive object={group} />;
}

export function RespiratoryMicroScene({ sceneKey }: { sceneKey: string }) {
  if (sceneKey === "resp-bronchiole") {
    return <RealBronchialTreeMicro />;
  }
  return <AlveolusMesh />;
}
