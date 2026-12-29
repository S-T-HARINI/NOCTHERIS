"use client";

import React, { useEffect, useState } from "react";
import * as THREE from "three";
import { WebGLCanvasWrapper } from "@/components/three/WebGLCanvasWrapper";
import { LightingRig } from "@/components/three/LightingRig";
import { CameraController } from "@/components/three/CameraController";
import { loadGLTFAsset } from "@/lib/assets/gltf-loader";
import {
  getSharedZAnatomyTransform,
  getZAnatomyObjectName,
  type ZAnatomyTransform,
} from "@/lib/assets/zanatomy-alignment";
import { ZANATOMY_MODEL_URLS } from "@/lib/assets/zanatomy-mapper";
import {
  createBonePBRMaps,
  createMusclePBRMaps,
} from "@/lib/assets/procedural-pbr-textures";
import type { MovementPlane } from "@/types/simulation";

function PlaneGuide({ plane, active }: { plane: MovementPlane; active: boolean }) {
  if (!active) return null;
  const rotation: [number, number, number] =
    plane === "sagittal" ? [0, Math.PI / 2, 0] : plane === "coronal" ? [0, 0, 0] : [Math.PI / 2, 0, 0];
  return (
    <mesh rotation={rotation}>
      <planeGeometry args={[1.3, 1.3]} />
      <meshBasicMaterial color="#22d3ee" transparent opacity={0.1} side={2} depthWrite={false} />
    </mesh>
  );
}

interface JointRigData {
  root: THREE.Group;
  distalPivot: THREE.Group;
  muscleMats: THREE.MeshStandardMaterial[];
}

function normalizeToNormSpace(
  src: THREE.Mesh,
  transform: ZAnatomyTransform,
  mat: THREE.Material
): THREE.Mesh {
  const clone = src.clone(false);
  clone.geometry = src.geometry;
  src.updateMatrixWorld(true);
  const m = new THREE.Matrix4().copy(src.matrixWorld);
  const s = new THREE.Matrix4().makeScale(transform.scale, transform.scale, transform.scale);
  const t = new THREE.Matrix4().makeTranslation(
    transform.offset[0],
    transform.offset[1],
    transform.offset[2]
  );
  m.premultiply(s).premultiply(t);
  m.decompose(clone.position, clone.quaternion, clone.scale);
  clone.material = mat;
  clone.castShadow = true;
  clone.receiveShadow = true;
  return clone;
}

function useRealisticJointRig(jointId: string): JointRigData | null {
  const [rig, setRig] = useState<JointRigData | null>(null);

  useEffect(() => {
    let active = true;
    const bonePbr = createBonePBRMaps();
    const musPbr = createMusclePBRMaps();

    Promise.all([
      loadGLTFAsset(ZANATOMY_MODEL_URLS.skeletal),
      loadGLTFAsset(ZANATOMY_MODEL_URLS.joints),
      loadGLTFAsset(ZANATOMY_MODEL_URLS.muscular),
      getSharedZAnatomyTransform(),
    ]).then(([skel, joints, mus, transform]) => {
      if (!active || !skel) return;

      const boneMat = new THREE.MeshStandardMaterial({
        color: "#e8e0cc",
        roughness: 0.52,
        bumpMap: bonePbr.bumpMap,
        bumpScale: 0.003,
        side: THREE.DoubleSide,
      });
      const ligMat = new THREE.MeshStandardMaterial({
        color: "#7dd3fc",
        roughness: 0.3,
        transparent: true,
        opacity: 0.72,
        side: THREE.DoubleSide,
      });
      const musMat = new THREE.MeshStandardMaterial({
        color: "#b03d42",
        roughness: 0.42,
        transparent: true,
        opacity: 0.58,
        bumpMap: musPbr.bumpMap,
        bumpScale: 0.003,
        side: THREE.DoubleSide,
      });

      const isProximal = (l: string): boolean => {
        if (jointId === "elbow") return l === "humerus.r";
        if (jointId === "knee") return l === "femur.r" || l === "patella.r";
        if (jointId === "shoulder") return l === "scapula.r" || l === "clavicle.r";
        return l === "hip bone.r" || l === "sacrum";
      };

      const isDistal = (l: string): boolean => {
        if (jointId === "elbow") return l === "radius.r" || l === "ulna.r";
        if (jointId === "knee") return l === "tibia.r" || l === "fibula.r";
        if (jointId === "shoulder") return l === "humerus.r";
        return l === "femur.r";
      };

      const isJointLig = (l: string): boolean => {
        if (jointId === "elbow") return l.includes("elbow") || l.includes("annular ligament of radius.r");
        if (jointId === "knee")
          return (
            l.includes("knee") ||
            l.includes("cruciate") ||
            l.includes("meniscus.r") ||
            l.includes("fibular collateral ligament.r") ||
            l.includes("tibial collateral ligament.r")
          );
        if (jointId === "shoulder")
          return l.includes("shoulder") || l.includes("glenohumeral") || l.includes("acromioclavicular.r");
        return l.includes("hip joint.r") || l.includes("head of femur.r") || l.includes("iliofemoral.r");
      };

      const isJointMuscle = (l: string): boolean => {
        if (jointId === "elbow")
          return (l.includes("biceps brachii.r") || l.includes("triceps brachii.r")) && !l.includes("fascia");
        if (jointId === "knee")
          return (l.includes("rectus femoris.r") || l.includes("biceps femoris.r")) && !l.includes("fascia");
        if (jointId === "shoulder") return l.includes("deltoid.r") && !l.includes("fascia");
        return l.includes("iliopsoas.r") || l.includes("gluteus maximus.r");
      };

      const proximalGroup = new THREE.Group();
      const distalGroup = new THREE.Group();
      const proxBox = new THREE.Box3();
      const distBox = new THREE.Box3();

      skel.scene.traverse((obj) => {
        if (!(obj instanceof THREE.Mesh)) return;
        const l = getZAnatomyObjectName(obj).toLowerCase();
        if (isProximal(l)) {
          const m = normalizeToNormSpace(obj, transform, boneMat);
          proximalGroup.add(m);
          proxBox.expandByObject(m);
        } else if (isDistal(l)) {
          const m = normalizeToNormSpace(obj, transform, boneMat);
          distalGroup.add(m);
          distBox.expandByObject(m);
        }
      });

      if (proximalGroup.children.length === 0 || distalGroup.children.length === 0) {
        return;
      }

      if (joints) {
        joints.scene.traverse((obj) => {
          if (!(obj instanceof THREE.Mesh)) return;
          const l = getZAnatomyObjectName(obj).toLowerCase();
          if (l.includes(".l")) return;
          if (isJointLig(l)) {
            proximalGroup.add(normalizeToNormSpace(obj, transform, ligMat));
          }
        });
      }

      if (mus) {
        mus.scene.traverse((obj) => {
          if (!(obj instanceof THREE.Mesh)) return;
          const l = getZAnatomyObjectName(obj).toLowerCase();
          if (isJointMuscle(l)) {
            proximalGroup.add(normalizeToNormSpace(obj, transform, musMat));
          }
        });
      }

      // Compute exact anatomical pivot at interface between proximal & distal bones
      const proxCenter = new THREE.Vector3();
      const distCenter = new THREE.Vector3();
      proxBox.getCenter(proxCenter);
      distBox.getCenter(distCenter);

      const pivot = new THREE.Vector3(
        distCenter.x,
        jointId === "shoulder" || jointId === "hip"
          ? distBox.max.y - (distBox.max.y - distBox.min.y) * 0.08
          : (proxBox.min.y + distBox.max.y) * 0.5,
        (proxCenter.z + distCenter.z) * 0.5
      );

      // Re-center whole rig around pivot at origin (0,0,0)
      proximalGroup.position.set(-pivot.x, -pivot.y, -pivot.z);
      distalGroup.position.set(-pivot.x, -pivot.y, -pivot.z);

      const distalPivot = new THREE.Group();
      distalPivot.add(distalGroup);

      const totalBox = new THREE.Box3().copy(proxBox).union(distBox);
      const totalSize = new THREE.Vector3();
      totalBox.getSize(totalSize);
      const normScale = 0.92 / Math.max(0.15, totalSize.y);

      const root = new THREE.Group();
      root.add(proximalGroup);
      root.add(distalPivot);
      root.scale.setScalar(normScale);

      setRig({ root, distalPivot, muscleMats: [musMat] });
    });

    return () => {
      active = false;
    };
  }, [jointId]);

  return rig;
}

function SimplifiedFallbackRig({
  jointId,
  flexRad,
  abdRad,
  flexionDeg,
}: {
  jointId: string;
  flexRad: number;
  abdRad: number;
  flexionDeg: number;
}) {
  return (
    <>
      <group position={[0, 0.28, 0]}>
        <mesh>
          <cylinderGeometry args={[0.042, 0.048, 0.52, 18]} />
          <meshStandardMaterial color="#e2ddd0" roughness={0.55} />
        </mesh>
        <mesh
          position={[jointId === "knee" ? 0 : 0.065, 0, jointId === "knee" ? -0.065 : 0.04]}
          scale={[0.8, 1.4, 0.8]}
        >
          <sphereGeometry args={[0.052, 16, 14]} />
          <meshStandardMaterial
            color="#c45c5c"
            emissive={Math.abs(flexionDeg) > 40 ? "#7f1d1d" : "#000000"}
            emissiveIntensity={0.4}
          />
        </mesh>
      </group>
      <mesh>
        <sphereGeometry args={[0.062, 20, 18]} />
        <meshStandardMaterial color="#7dd3fc" transparent opacity={0.78} roughness={0.25} />
      </mesh>
      <group
        rotation={
          jointId === "shoulder"
            ? [-flexRad, 0, abdRad]
            : jointId === "knee"
            ? [flexRad, 0, 0]
            : [-flexRad, 0, 0]
        }
      >
        <mesh position={[0, -0.26, 0]}>
          <cylinderGeometry args={[0.038, 0.032, 0.5, 18]} />
          <meshStandardMaterial color="#d8d1be" roughness={0.55} />
        </mesh>
      </group>
    </>
  );
}

function RealisticJointScene({
  jointId,
  flexionDeg,
  abductionDeg,
}: {
  jointId: string;
  flexionDeg: number;
  abductionDeg: number;
}) {
  const rig = useRealisticJointRig(jointId);
  const flexRad = (flexionDeg * Math.PI) / 180;
  const abdRad = (abductionDeg * Math.PI) / 180;

  useEffect(() => {
    if (!rig) return;
    if (jointId === "shoulder" || jointId === "hip") {
      rig.distalPivot.rotation.set(-flexRad, 0, -abdRad);
    } else if (jointId === "knee") {
      rig.distalPivot.rotation.set(flexRad, 0, 0);
    } else {
      rig.distalPivot.rotation.set(-flexRad, 0, 0);
    }

    const activation = Math.min(1, Math.abs(flexionDeg) / 120);
    for (const m of rig.muscleMats) {
      m.emissive.set("#991b1b");
      m.emissiveIntensity = activation * 0.45;
    }
  }, [rig, jointId, flexRad, abdRad, flexionDeg]);

  if (!rig) {
    return (
      <SimplifiedFallbackRig
        jointId={jointId}
        flexRad={flexRad}
        abdRad={abdRad}
        flexionDeg={flexionDeg}
      />
    );
  }

  return (
    <group>
      <primitive object={rig.root} />
      {/* Subtle cyan joint axis marker */}
      <mesh>
        <sphereGeometry args={[0.018, 16, 16]} />
        <meshBasicMaterial color="#22d3ee" transparent opacity={0.8} />
      </mesh>
    </group>
  );
}

export function BiomechanicsCanvas({
  jointId,
  flexionDeg,
  abductionDeg,
  showPlanes,
}: {
  jointId: string;
  flexionDeg: number;
  abductionDeg: number;
  showPlanes: Record<MovementPlane, boolean>;
}) {
  return (
    <WebGLCanvasWrapper
      cameraPosition={[0.78, 0.2, 1.15]}
      fov={40}
      localClippingEnabled={false}
      ariaLabel={`3D biomechanics joint rig: ${jointId}`}
    >
      <LightingRig showFloor={false} />
      <CameraController
        desiredPosition={[0.78, 0.2, 1.15]}
        desiredTarget={[0, 0, 0]}
        revision={jointId.length}
        minDistance={0.35}
        maxDistance={3.2}
      />

      <PlaneGuide plane="sagittal" active={showPlanes.sagittal} />
      <PlaneGuide plane="coronal" active={showPlanes.coronal} />
      <PlaneGuide plane="transverse" active={showPlanes.transverse} />

      <RealisticJointScene
        jointId={jointId}
        flexionDeg={flexionDeg}
        abductionDeg={abductionDeg}
      />
    </WebGLCanvasWrapper>
  );
}
