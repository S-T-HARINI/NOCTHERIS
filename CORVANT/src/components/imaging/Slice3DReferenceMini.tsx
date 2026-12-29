"use client";

import React, { useEffect, useState } from "react";
import * as THREE from "three";
import { WebGLCanvasWrapper } from "@/components/three/WebGLCanvasWrapper";
import { LightingRig } from "@/components/three/LightingRig";
import { loadGLTFAsset } from "@/lib/assets/gltf-loader";
import { getSharedZAnatomyTransform } from "@/lib/assets/zanatomy-alignment";
import { ZANATOMY_MODEL_URLS } from "@/lib/assets/zanatomy-mapper";
import type { ImagingPlane } from "@/types/imaging";

function MiniZAnatomyBody({
  plane,
  bodyPositionNormalized,
}: {
  plane: ImagingPlane;
  bodyPositionNormalized: number;
}) {
  const [body, setBody] = useState<THREE.Group | null>(null);

  useEffect(() => {
    let active = true;
    Promise.all([
      loadGLTFAsset(ZANATOMY_MODEL_URLS.skeletal),
      getSharedZAnatomyTransform(),
    ]).then(([gltf, t]) => {
      if (!active || !gltf) return;
      const cloned = gltf.scene.clone(true);
      cloned.traverse((obj) => {
        if (!(obj instanceof THREE.Mesh)) return;
        obj.material = new THREE.MeshStandardMaterial({
          color: "#d4d8e0",
          transparent: true,
          opacity: 0.42,
          depthWrite: false,
          roughness: 0.55,
          side: THREE.DoubleSide,
        });
      });
      const wrapper = new THREE.Group();
      cloned.scale.setScalar(t.scale);
      cloned.position.set(t.offset[0], t.offset[1] - 0.86, t.offset[2]);
      wrapper.add(cloned);
      setBody(wrapper);
    });
    return () => {
      active = false;
    };
  }, []);

  const sliceY = -0.82 + bodyPositionNormalized * 1.64;

  return (
    <group>
      {body && <primitive object={body} />}
      {plane === "axial" && (
        <mesh position={[0, sliceY, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <planeGeometry args={[0.92, 0.58]} />
          <meshBasicMaterial color="#22d3ee" transparent opacity={0.42} side={THREE.DoubleSide} />
        </mesh>
      )}
      {plane === "sagittal" && (
        <mesh position={[0, 0, 0]} rotation={[0, Math.PI / 2, 0]}>
          <planeGeometry args={[0.58, 1.76]} />
          <meshBasicMaterial color="#22d3ee" transparent opacity={0.36} side={THREE.DoubleSide} />
        </mesh>
      )}
      {plane === "coronal" && (
        <mesh position={[0, 0, 0.02]}>
          <planeGeometry args={[0.88, 1.76]} />
          <meshBasicMaterial color="#22d3ee" transparent opacity={0.36} side={THREE.DoubleSide} />
        </mesh>
      )}
    </group>
  );
}

export function Slice3DReferenceMini({
  plane,
  bodyPositionNormalized,
}: {
  plane: ImagingPlane;
  bodyPositionNormalized: number;
}) {
  return (
    <div className="h-44 w-28 shrink-0 overflow-hidden rounded-lg border border-corvant-border bg-black/80">
      <WebGLCanvasWrapper
        cameraPosition={[0, 0.06, 2.55]}
        fov={38}
        localClippingEnabled={false}
        ariaLabel="3D Z-Anatomy slice plane locator"
      >
        <LightingRig showFloor={false} />
        <MiniZAnatomyBody plane={plane} bodyPositionNormalized={bodyPositionNormalized} />
      </WebGLCanvasWrapper>
    </div>
  );
}
