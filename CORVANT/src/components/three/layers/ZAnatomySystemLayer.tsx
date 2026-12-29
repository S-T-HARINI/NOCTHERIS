"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { loadGLTFAsset } from "@/lib/assets/gltf-loader";
import {
  getSharedZAnatomyTransform,
  getZAnatomyObjectName,
  type ZAnatomyTransform,
} from "@/lib/assets/zanatomy-alignment";
import { matchZAnatomyToSpecimenId } from "@/lib/assets/zanatomy-mapper";

export type RealisticSystemStyle =
  | "skeletal"
  | "joints"
  | "muscular"
  | "nervous"
  | "cardiovascular"
  | "visceral"
  | "lymphatic";

export type ShellRole =
  | "none"
  | "pleura"
  | "omentum"
  | "lung_lobe"
  | "liver_capsule"
  | "heart_wall"
  | "cortex_shell";

interface ManagedMeshRecord {
  mesh: THREE.Mesh;
  material: THREE.MeshStandardMaterial;
  baseColor: THREE.Color;
  baseEmissive: THREE.Color;
  baseRoughness: number;
  baseMetalness: number;
  baseOpacityMul: number;
  shellRole: ShellRole;
  origPos: THREE.Vector3;
  explodeLocalDelta: THREE.Vector3;
  zaName: string;
  specimenId: string | null;
}

export interface ZAnatomySystemLayerProps {
  url: string;
  styleKey: RealisticSystemStyle;
  visible: boolean;
  opacity: number;
  highlighted: boolean;
  selectedStructureId: string | null;
  selectedMeshName: string | null;
  hoveredMeshName: string | null;
  isolatedStructureId: string | null;
  isolatedMeshName: string | null;
  hiddenMeshNames?: string[];
  peelShells?: boolean;
  explodeFactor?: number;
  clippingPlanes: THREE.Plane[];
  explodeOffset: [number, number, number];
  onSelect: (specimenId: string | null, meshName: string) => void;
  onHover: (specimenId: string | null, meshName: string | null) => void;
  onLoadState?: (key: string, loaded: boolean) => void;
  fallback?: React.ReactNode;
}

interface TunedMaterialMeta {
  color: THREE.Color;
  roughness: number;
  metalness: number;
  baseOpacityMul: number;
  shellRole: ShellRole;
}

function tuneMaterialForSystem(
  src: THREE.MeshStandardMaterial,
  styleKey: RealisticSystemStyle,
  zaName: string
): TunedMaterialMeta {
  const lower = zaName.toLowerCase();
  const base = src.color ? src.color.clone() : new THREE.Color("#cbd5e1");

  switch (styleKey) {
    case "skeletal":
      return {
        color: base.clone().lerp(new THREE.Color("#e8e0cc"), 0.55),
        roughness: 0.54,
        metalness: 0.03,
        baseOpacityMul: 1,
        shellRole: "none",
      };
    case "joints":
      return {
        color: base.clone().lerp(new THREE.Color("#9bd5ea"), 0.45),
        roughness: 0.32,
        metalness: 0.06,
        baseOpacityMul: 1,
        shellRole: "none",
      };
    case "muscular":
      return {
        color:
          lower.includes("fascia") ||
          lower.includes("aponeurosis") ||
          lower.includes("retinaculum")
            ? new THREE.Color("#b5bec8")
            : base.clone().lerp(new THREE.Color("#a6363b"), 0.54),
        roughness: 0.44,
        metalness: 0.04,
        baseOpacityMul: 1,
        shellRole: "none",
      };
    case "nervous": {
      const isVentricle = lower.includes("ventricle");
      const isHippocampus = lower.includes("hippocamp");
      const isMidOrStem =
        lower.includes("midbrain") ||
        lower.includes("pons") ||
        lower.includes("medulla") ||
        lower.includes("brainstem") ||
        lower.includes("thalam");
      const isMeninges =
        lower.includes("dura") ||
        lower.includes("arachnoid") ||
        lower.includes("falx") ||
        lower.includes("tentorium");
      const isCortex =
        !isVentricle &&
        !isHippocampus &&
        !isMidOrStem &&
        !isMeninges &&
        (lower.includes("cerebr") ||
          lower.includes("gyrus") ||
          lower.includes("cortex") ||
          lower.includes("frontal lobe") ||
          lower.includes("parietal lobe") ||
          lower.includes("temporal lobe") ||
          lower.includes("occipital lobe") ||
          lower.includes("insula") ||
          lower.includes("hemisphere"));

      if (isVentricle) {
        return {
          color: new THREE.Color("#7bd5f5"),
          roughness: 0.25,
          metalness: 0.08,
          baseOpacityMul: 1,
          shellRole: "none",
        };
      }
      if (isHippocampus) {
        return {
          color: new THREE.Color("#e8a27a"),
          roughness: 0.36,
          metalness: 0.05,
          baseOpacityMul: 1,
          shellRole: "none",
        };
      }
      if (isMidOrStem) {
        return {
          color: new THREE.Color("#e4cfa8"),
          roughness: 0.38,
          metalness: 0.04,
          baseOpacityMul: 1,
          shellRole: "none",
        };
      }
      if (isMeninges) {
        return {
          color: new THREE.Color("#c9c0ab"),
          roughness: 0.5,
          metalness: 0.02,
          baseOpacityMul: 0.45,
          shellRole: "cortex_shell",
        };
      }
      if (isCortex) {
        return {
          color: base.clone().lerp(new THREE.Color("#dfb997"), 0.45),
          roughness: 0.4,
          metalness: 0.04,
          baseOpacityMul: 1,
          shellRole: "cortex_shell",
        };
      }
      if (lower.includes("cerebell") || lower.includes("lingula")) {
        return {
          color: base.clone().lerp(new THREE.Color("#cf9e87"), 0.45),
          roughness: 0.42,
          metalness: 0.04,
          baseOpacityMul: 1,
          shellRole: "none",
        };
      }
      return {
        color: new THREE.Color("#f0d365"),
        roughness: 0.36,
        metalness: 0.05,
        baseOpacityMul: 1,
        shellRole: "none",
      };
    }
    case "cardiovascular": {
      const isValve =
        lower.includes("leaflet") ||
        lower.includes("cusp") ||
        lower.includes("valve") ||
        lower.includes("semilunar");
      const isPapillary = lower.includes("papillary") || lower.includes("chordae");
      const isChamberWall =
        /^(left|right)\s+(ventricle|atrium)$/.test(lower) ||
        lower.includes("auricle of");
      const isCoronary =
        lower.includes("interventricular artery") ||
        lower.includes("circumflex artery") ||
        lower.includes("coronary");
      const isVein =
        /\bvein\b|\bvena\b|\bvenous\b|\bsinus\b|\bjugular\b|\bsaphenous\b|\bcephalic\b|\bbasilic\b|\bhepatic portal\b/.test(
          lower
        );

      if (isValve) {
        return {
          color: new THREE.Color("#f0ead9"),
          roughness: 0.28,
          metalness: 0.06,
          baseOpacityMul: 1,
          shellRole: "none",
        };
      }
      if (isPapillary) {
        return {
          color: new THREE.Color("#c94c57"),
          roughness: 0.34,
          metalness: 0.05,
          baseOpacityMul: 1,
          shellRole: "none",
        };
      }
      if (isChamberWall) {
        return {
          color: new THREE.Color("#9e2b36"),
          roughness: 0.3,
          metalness: 0.06,
          baseOpacityMul: 1,
          shellRole: "heart_wall",
        };
      }
      if (isCoronary) {
        return {
          color: isVein ? new THREE.Color("#3b7be6") : new THREE.Color("#ef3c4d"),
          roughness: 0.26,
          metalness: 0.08,
          baseOpacityMul: 1,
          shellRole: "none",
        };
      }
      return {
        color: isVein ? new THREE.Color("#2e6fd9") : new THREE.Color("#c82e3c"),
        roughness: 0.28,
        metalness: 0.07,
        baseOpacityMul: 1,
        shellRole: "none",
      };
    }
    case "lymphatic":
      return {
        color: base.clone().lerp(new THREE.Color("#4ea876"), 0.6),
        roughness: 0.42,
        metalness: 0.04,
        baseOpacityMul: 1,
        shellRole: "none",
      };
    case "visceral":
    default: {
      // 1. Serous Pleura membrane — keep super faint by default, vanish on peel/explode
      if (lower === "pleura" || lower.includes("pleura")) {
        return {
          color: new THREE.Color("#a5d8e8"),
          roughness: 0.25,
          metalness: 0.02,
          baseOpacityMul: 0.14,
          shellRole: "pleura",
        };
      }
      // 2. Omenta & Mesenteries — translucent adipose apron, vanishes on peel/explode
      if (
        lower.includes("omentum") ||
        lower.includes("mesocolon") ||
        lower.includes("meso-appendix") ||
        lower.includes("mesentery")
      ) {
        return {
          color: new THREE.Color("#c8a45c"),
          roughness: 0.56,
          metalness: 0.02,
          baseOpacityMul: 0.54,
          shellRole: "omentum",
        };
      }
      // 3. Airway & full segmental bronchi — crisp cartilage ivory-blue, always anchored!
      if (
        lower.includes("bronch") ||
        lower.includes("trachea") ||
        lower.includes("larynx") ||
        lower.includes("epiglottis")
      ) {
        return {
          color: new THREE.Color("#b8d8eb"),
          roughness: 0.36,
          metalness: 0.05,
          baseOpacityMul: 1,
          shellRole: "none",
        };
      }
      // 4. Lung lobes — realistic pinkish-coral spongy parenchyma, peels to expose bronchi
      if (lower.includes("lobe of") && lower.includes("lung")) {
        return {
          color: new THREE.Color("#d48a8e"),
          roughness: 0.46,
          metalness: 0.03,
          baseOpacityMul: 1,
          shellRole: "lung_lobe",
        };
      }
      if (lower.includes("lung")) {
        return {
          color: new THREE.Color("#d48a8e"),
          roughness: 0.46,
          metalness: 0.03,
          baseOpacityMul: 1,
          shellRole: "lung_lobe",
        };
      }
      // 5. Liver outer capsule vs 8 Couinaud hepatic segments vs gallbladder & bile duct
      if (lower === "liver") {
        return {
          color: new THREE.Color("#6e2c22"),
          roughness: 0.28,
          metalness: 0.06,
          baseOpacityMul: 1,
          shellRole: "liver_capsule",
        };
      }
      if (lower.includes("segment of liver")) {
        return {
          color: new THREE.Color("#8b3b2f"),
          roughness: 0.34,
          metalness: 0.05,
          baseOpacityMul: 1,
          shellRole: "none",
        };
      }
      if (lower.includes("gallbladder")) {
        return {
          color: new THREE.Color("#3f8554"),
          roughness: 0.28,
          metalness: 0.06,
          baseOpacityMul: 1,
          shellRole: "none",
        };
      }
      if (lower.includes("bile duct") || lower.includes("hepatic duct") || lower.includes("cystic duct")) {
        return {
          color: new THREE.Color("#5ea96e"),
          roughness: 0.34,
          metalness: 0.05,
          baseOpacityMul: 1,
          shellRole: "none",
        };
      }
      // 6. Pancreas & ducts
      if (lower.includes("pancreatic duct")) {
        return {
          color: new THREE.Color("#e8f0d8"),
          roughness: 0.3,
          metalness: 0.06,
          baseOpacityMul: 1,
          shellRole: "none",
        };
      }
      if (lower.includes("pancreas")) {
        return {
          color: new THREE.Color("#d9a966"),
          roughness: 0.44,
          metalness: 0.03,
          baseOpacityMul: 1,
          shellRole: "none",
        };
      }
      // 7. Urinary tract
      if (lower.includes("renal pelvis") || lower.includes("ureter") || lower.includes("urethra")) {
        return {
          color: new THREE.Color("#dfceb0"),
          roughness: 0.36,
          metalness: 0.04,
          baseOpacityMul: 1,
          shellRole: "none",
        };
      }
      if (lower.includes("kidney")) {
        return {
          color: new THREE.Color("#7f3b49"),
          roughness: 0.32,
          metalness: 0.06,
          baseOpacityMul: 1,
          shellRole: "none",
        };
      }
      if (lower.includes("urinary bladder")) {
        return {
          color: new THREE.Color("#c98a73"),
          roughness: 0.42,
          metalness: 0.04,
          baseOpacityMul: 1,
          shellRole: "none",
        };
      }
      // 8. Endocrine & glands
      if (lower.includes("suprarenal") || lower.includes("thyroid") || lower.includes("parathyroid")) {
        return {
          color: new THREE.Color("#c78b4a"),
          roughness: 0.4,
          metalness: 0.04,
          baseOpacityMul: 1,
          shellRole: "none",
        };
      }
      // 9. GI tract differentiation
      if (lower.includes("stomach")) {
        return {
          color: new THREE.Color("#c7786a"),
          roughness: 0.36,
          metalness: 0.05,
          baseOpacityMul: 1,
          shellRole: "none",
        };
      }
      if (lower.includes("duodenum") || lower.includes("jejunum") || lower.includes("ileum")) {
        return {
          color: new THREE.Color("#d0967f"),
          roughness: 0.38,
          metalness: 0.04,
          baseOpacityMul: 1,
          shellRole: "none",
        };
      }
      if (lower.includes("colon") || lower.includes("taenia") || lower.includes("appendix") || lower.includes("rectum") || lower.includes("caecum")) {
        return {
          color: new THREE.Color("#bc7d68"),
          roughness: 0.42,
          metalness: 0.04,
          baseOpacityMul: 1,
          shellRole: "none",
        };
      }
      if (lower.includes("oesophagus") || lower.includes("esophagus") || lower.includes("pharynx")) {
        return {
          color: new THREE.Color("#c5857b"),
          roughness: 0.42,
          metalness: 0.04,
          baseOpacityMul: 1,
          shellRole: "none",
        };
      }
      if (lower.includes("spleen")) {
        return {
          color: new THREE.Color("#6b2f45"),
          roughness: 0.34,
          metalness: 0.05,
          baseOpacityMul: 1,
          shellRole: "none",
        };
      }
      return {
        color: base.clone().lerp(new THREE.Color("#c6866a"), 0.25),
        roughness: 0.38,
        metalness: 0.04,
        baseOpacityMul: 1,
        shellRole: "none",
      };
    }
  }
}

/**
 * Computes a world-space explosion offset (in CORVANT meters) for each individual
 * Z-Anatomy mesh so organ lobes fan apart realistically around anchored internal
 * structures (trachea + bronchi, hepatic segments, pancreatic duct, heart valves,
 * brain ventricles).
 */
function computePerMeshWorldExplode(
  styleKey: RealisticSystemStyle,
  zaName: string,
  normCenter: THREE.Vector3
): THREE.Vector3 {
  const lower = zaName.toLowerCase();
  const sideSign = normCenter.x >= 0 ? 1 : -1;

  if (styleKey === "visceral") {
    // Anchor central airway tree & segmental bronchi so lung lobes peel AWAY from them!
    if (
      lower.includes("bronch") ||
      lower.includes("trachea") ||
      lower.includes("larynx") ||
      lower.includes("epiglottis")
    ) {
      return new THREE.Vector3(0, 0, 0);
    }

    // Pleura lifts outward and forward before fading
    if (lower.includes("pleura")) {
      return new THREE.Vector3(sideSign * 0.24, 0.04, 0.14);
    }

    // Lung lobes fan outward laterally & vertically to expose ALL 18+ segmental bronchi
    if (lower.includes("lobe of") && lower.includes("lung")) {
      const yShift = lower.includes("superior")
        ? 0.11
        : lower.includes("inferior")
        ? -0.1
        : 0.0;
      const zShift = lower.includes("middle") ? 0.1 : lower.includes("superior") ? 0.05 : -0.02;
      return new THREE.Vector3(sideSign * 0.23, yShift, zShift);
    }
    if (lower.includes("lung")) {
      return new THREE.Vector3(sideSign * 0.22, 0.02, 0.04);
    }

    // Omenta & mesenteries lift cleanly anteriorly
    if (lower.includes("omentum") || lower.includes("mesocolon") || lower.includes("meso-appendix")) {
      return new THREE.Vector3(0, -0.02, 0.18);
    }

    // Liver capsule lifts right-superior-anterior revealing 8 Couinaud segments
    if (lower === "liver") {
      return new THREE.Vector3(sideSign * 0.22, 0.11, 0.12);
    }
    if (lower.includes("segment of liver")) {
      const radialX = normCenter.x * 0.9;
      const radialY = (normCenter.y - 1.15) * 0.6;
      return new THREE.Vector3(radialX * 0.18 + sideSign * 0.07, radialY * 0.35 + 0.04, 0.04);
    }
    if (lower.includes("gallbladder")) {
      return new THREE.Vector3(sideSign * 0.12, -0.04, 0.12);
    }
    if (lower.includes("bile duct") || lower.includes("hepatic duct") || lower.includes("cystic duct")) {
      return new THREE.Vector3(sideSign * 0.04, -0.02, 0.06);
    }

    // Pancreas stays close to midline; ducts stay anchored
    if (lower.includes("pancreatic duct")) {
      return new THREE.Vector3(0, 0, 0.02);
    }
    if (lower.includes("pancreas")) {
      return new THREE.Vector3(0, 0, 0.0);
    }

    // Stomach swings left-anterior; spleen far left-posterior
    if (lower.includes("stomach")) {
      return new THREE.Vector3(sideSign * 0.15, 0.02, 0.11);
    }
    if (lower.includes("spleen")) {
      return new THREE.Vector3(sideSign * 0.18, 0.03, -0.08);
    }

    // Kidneys & adrenal glands spread slightly laterally & posteriorly
    if (lower.includes("kidney")) {
      return new THREE.Vector3(sideSign * 0.14, 0.0, -0.1);
    }
    if (lower.includes("renal pelvis") || lower.includes("ureter")) {
      return new THREE.Vector3(sideSign * 0.06, -0.01, -0.06);
    }
    if (lower.includes("suprarenal")) {
      return new THREE.Vector3(sideSign * 0.14, 0.05, -0.09);
    }

    // GI intestines fan forward & slightly inferior
    if (lower.includes("colon") || lower.includes("taenia") || lower.includes("appendix")) {
      return new THREE.Vector3(sideSign * 0.11, -0.06, 0.1);
    }
    if (lower.includes("duodenum") || lower.includes("jejunum") || lower.includes("ileum")) {
      return new THREE.Vector3(normCenter.x * 0.4, -0.05, 0.12);
    }
    if (lower.includes("urinary bladder") || lower.includes("prostate")) {
      return new THREE.Vector3(0, -0.07, 0.1);
    }

    // Gentle default outward push for remaining visceral structures
    return new THREE.Vector3(normCenter.x * 0.45, 0, 0.05);
  }

  if (styleKey === "cardiovascular") {
    // Anchor heart valves & papillary muscles so outer chambers peel off them!
    if (lower.includes("leaflet") || lower.includes("cusp") || lower.includes("valve") || lower.includes("papillary")) {
      return new THREE.Vector3(0, 0, 0);
    }
    if (/^(left|right)\s+(ventricle|atrium)$/.test(lower) || lower.includes("auricle of")) {
      const isLeft = lower.includes("left");
      const isAtrium = lower.includes("atrium") || lower.includes("auricle");
      return new THREE.Vector3(
        (isLeft ? 1 : -1) * 0.085,
        isAtrium ? 0.045 : -0.045,
        isAtrium ? -0.03 : 0.06
      );
    }
    return new THREE.Vector3(normCenter.x * 0.25, 0, normCenter.z * 0.2);
  }

  if (styleKey === "nervous") {
    // Anchor deep ventricles, hippocampus, brainstem
    if (
      lower.includes("ventricle") ||
      lower.includes("hippocamp") ||
      lower.includes("midbrain") ||
      lower.includes("pons") ||
      lower.includes("medulla") ||
      lower.includes("thalam")
    ) {
      return new THREE.Vector3(0, 0, 0);
    }
    if (
      lower.includes("cerebr") ||
      lower.includes("gyrus") ||
      lower.includes("cortex") ||
      lower.includes("lobe") ||
      lower.includes("falx") ||
      lower.includes("dura")
    ) {
      return new THREE.Vector3(sideSign * 0.14, 0.07, normCenter.z * 0.35);
    }
    return new THREE.Vector3(normCenter.x * 0.2, 0, 0);
  }

  if (styleKey === "skeletal") {
    if (lower.includes("rib") || lower.includes("sternum") || lower.includes("costal")) {
      return new THREE.Vector3(sideSign * 0.12, 0, normCenter.z > 0 ? 0.09 : -0.05);
    }
    return new THREE.Vector3(normCenter.x * 0.18, 0, normCenter.z * 0.1);
  }

  if (styleKey === "muscular") {
    return new THREE.Vector3(normCenter.x * 0.32, 0, normCenter.z * 0.25);
  }

  if (styleKey === "joints") {
    return new THREE.Vector3(normCenter.x * 0.2, 0, normCenter.z * 0.12);
  }

  return new THREE.Vector3(normCenter.x * 0.22, 0, normCenter.z * 0.18);
}

export const ZAnatomySystemLayer = React.memo(function ZAnatomySystemLayer({
  url,
  styleKey,
  visible,
  opacity,
  highlighted,
  selectedStructureId,
  selectedMeshName,
  hoveredMeshName,
  isolatedStructureId,
  isolatedMeshName,
  hiddenMeshNames = [],
  peelShells = false,
  explodeFactor = 0,
  clippingPlanes,
  explodeOffset,
  onSelect,
  onHover,
  onLoadState,
  fallback = null,
}: ZAnatomySystemLayerProps) {
  const [sceneRoot, setSceneRoot] = useState<THREE.Group | null>(null);
  const [transform, setTransform] = useState<ZAnatomyTransform | null>(null);
  const [failed, setFailed] = useState(false);
  const recordsRef = useRef<ManagedMeshRecord[]>([]);

  useEffect(() => {
    let active = true;
    onLoadState?.(styleKey, false);

    Promise.all([loadGLTFAsset(url), getSharedZAnatomyTransform()]).then(
      ([gltf, sharedTransform]) => {
        if (!active) return;
        if (!gltf) {
          setFailed(true);
          onLoadState?.(styleKey, true);
          return;
        }

        // Clone scene graph so each layer holds independent materials, positions & visibility
        const cloned = gltf.scene.clone(true);
        cloned.updateMatrixWorld(true);
        const records: ManagedMeshRecord[] = [];
        const tmpBox = new THREE.Box3();
        const tmpCenter = new THREE.Vector3();
        const tmpInvParent = new THREE.Matrix4();
        const tmpNormalMat = new THREE.Matrix3();

        cloned.traverse((obj) => {
          if (!(obj instanceof THREE.Mesh)) return;
          const zaName = getZAnatomyObjectName(obj);
          const specimenId = matchZAnatomyToSpecimenId(zaName);

          const srcMat = Array.isArray(obj.material)
            ? (obj.material[0] as THREE.MeshStandardMaterial)
            : (obj.material as THREE.MeshStandardMaterial);

          const tuned = tuneMaterialForSystem(srcMat, styleKey, zaName);
          const mat = new THREE.MeshStandardMaterial({
            color: tuned.color,
            roughness: tuned.roughness,
            metalness: tuned.metalness,
            transparent: tuned.baseOpacityMul < 0.99,
            opacity: tuned.baseOpacityMul,
            side: THREE.DoubleSide,
          });

          obj.material = mat;
          obj.castShadow = styleKey === "skeletal" || styleKey === "muscular";
          obj.receiveShadow = true;
          obj.userData = {
            ...obj.userData,
            za_name: zaName,
            specimen_id: specimenId,
          };

          // Compute mesh world center in CORVANT normalized metric space
          tmpBox.setFromObject(obj);
          tmpBox.getCenter(tmpCenter);
          const normCenter = new THREE.Vector3(
            tmpCenter.x * sharedTransform.scale + sharedTransform.offset[0],
            tmpCenter.y * sharedTransform.scale + sharedTransform.offset[1],
            tmpCenter.z * sharedTransform.scale + sharedTransform.offset[2]
          );

          const worldDeltaMeters = computePerMeshWorldExplode(styleKey, zaName, normCenter);
          // Convert delta back to raw scene space, then into obj.parent's local space
          const rawDelta = worldDeltaMeters.clone().divideScalar(sharedTransform.scale);
          const explodeLocalDelta = rawDelta.clone();
          if (obj.parent) {
            tmpInvParent.copy(obj.parent.matrixWorld).invert();
            tmpNormalMat.setFromMatrix4(tmpInvParent);
            explodeLocalDelta.applyMatrix3(tmpNormalMat);
          }

          records.push({
            mesh: obj,
            material: mat,
            baseColor: tuned.color.clone(),
            baseEmissive: new THREE.Color("#000000"),
            baseRoughness: tuned.roughness,
            baseMetalness: tuned.metalness,
            baseOpacityMul: tuned.baseOpacityMul,
            shellRole: tuned.shellRole,
            origPos: obj.position.clone(),
            explodeLocalDelta,
            zaName,
            specimenId,
          });
        });

        recordsRef.current = records;
        setTransform(sharedTransform);
        setSceneRoot(cloned);
        onLoadState?.(styleKey, true);
      }
    );

    return () => {
      active = false;
      recordsRef.current.forEach((rec) => rec.material.dispose());
      recordsRef.current = [];
    };
  }, [url, styleKey, onLoadState]);

  // Apply reactive visibility, peeling, per-mesh explosion, opacity, isolation, highlight & clipping
  useEffect(() => {
    const records = recordsRef.current;
    if (!records.length) return;

    const hasClipping = clippingPlanes.length > 0;
    const isIsolatedMode = Boolean(isolatedMeshName || isolatedStructureId);
    const hiddenSet = new Set(hiddenMeshNames);
    const effExplode = isIsolatedMode ? 0 : explodeFactor;

    for (const rec of records) {
      // Non-destructive per-mesh spatial explosion offset
      rec.mesh.position
        .copy(rec.origPos)
        .addScaledVector(rec.explodeLocalDelta, effExplode);

      // Hide explicitly dissected individual meshes
      if (hiddenSet.has(rec.zaName)) {
        rec.mesh.visible = false;
        continue;
      }

      const isMeshSelected =
        (selectedMeshName && rec.zaName === selectedMeshName) ||
        (!selectedMeshName && selectedStructureId && rec.specimenId === selectedStructureId);
      const isMeshHovered = hoveredMeshName !== null && rec.zaName === hoveredMeshName;

      let meshVisible = visible;
      if (isIsolatedMode) {
        if (isolatedMeshName) {
          meshVisible = rec.zaName === isolatedMeshName;
        } else if (isolatedStructureId) {
          meshVisible = rec.specimenId === isolatedStructureId;
        }
      }

      if (!meshVisible) {
        rec.mesh.visible = false;
        continue;
      }

      // Shell peeling & fade calculations so Pleura/Omenta/Lobes never hide bronchi/valves/ducts
      let shellAlphaMul = rec.baseOpacityMul;
      if (!isIsolatedMode && !isMeshSelected) {
        if (rec.shellRole === "pleura" && (peelShells || effExplode > 0.1)) {
          meshVisible = false;
        } else if (rec.shellRole === "omentum" && (peelShells || effExplode > 0.12)) {
          meshVisible = false;
        } else if (rec.shellRole === "lung_lobe" && peelShells) {
          shellAlphaMul = Math.min(shellAlphaMul, 0.2);
        } else if (rec.shellRole === "liver_capsule" && peelShells) {
          shellAlphaMul = Math.min(shellAlphaMul, 0.2);
        } else if (rec.shellRole === "heart_wall" && peelShells) {
          shellAlphaMul = Math.min(shellAlphaMul, 0.22);
        } else if (rec.shellRole === "cortex_shell" && peelShells) {
          shellAlphaMul = Math.min(shellAlphaMul, 0.2);
        }
      }

      rec.mesh.visible = meshVisible;
      if (!meshVisible) continue;

      const baseOp = isIsolatedMode ? 1.0 : opacity;
      const effectiveOpacity = Math.max(0.04, Math.min(1, baseOp * shellAlphaMul));
      const mat = rec.material;
      mat.opacity = effectiveOpacity;
      mat.transparent = effectiveOpacity < 0.99;
      mat.depthWrite = effectiveOpacity >= 0.55;
      mat.clippingPlanes = hasClipping ? clippingPlanes : null;

      if (isMeshSelected) {
        mat.color.set("#67e8f9");
        mat.emissive.set("#22d3ee");
        mat.emissiveIntensity = 0.6;
      } else if (isMeshHovered) {
        mat.color.copy(rec.baseColor).lerp(new THREE.Color("#67e8f9"), 0.35);
        mat.emissive.set("#14b8a6");
        mat.emissiveIntensity = 0.38;
      } else if (highlighted) {
        mat.color.copy(rec.baseColor);
        mat.emissive.set("#22d3ee");
        mat.emissiveIntensity = 0.2;
      } else {
        // Subtle inner-structure clarity boost when outer shells are peeled
        const lower = rec.zaName.toLowerCase();
        const isRevealedInterior =
          peelShells &&
          (lower.includes("bronch") ||
            lower.includes("leaflet") ||
            lower.includes("papillary") ||
            lower.includes("pancreatic duct") ||
            lower.includes("bile duct") ||
            lower.includes("ventricle"));
        mat.color.copy(rec.baseColor);
        mat.emissive.set(isRevealedInterior ? rec.baseColor : "#000000");
        mat.emissiveIntensity = isRevealedInterior ? 0.14 : 0;
      }
      mat.needsUpdate = true;
    }
  }, [
    sceneRoot,
    visible,
    opacity,
    highlighted,
    selectedStructureId,
    selectedMeshName,
    hoveredMeshName,
    isolatedStructureId,
    isolatedMeshName,
    hiddenMeshNames,
    peelShells,
    explodeFactor,
    clippingPlanes,
  ]);

  const memoizedGroupProps = useMemo(
    () => ({
      onClick: (e: { stopPropagation: () => void; object: THREE.Object3D }) => {
        if (!visible || !e.object.visible) return;
        e.stopPropagation();
        const zaName = getZAnatomyObjectName(e.object);
        const specId =
          ((e.object.userData as { specimen_id?: string | null })?.specimen_id) ??
          matchZAnatomyToSpecimenId(zaName);
        onSelect(specId, zaName);
      },
      onPointerOver: (e: { stopPropagation: () => void; object: THREE.Object3D }) => {
        if (!visible || !e.object.visible) return;
        e.stopPropagation();
        const zaName = getZAnatomyObjectName(e.object);
        const specId =
          ((e.object.userData as { specimen_id?: string | null })?.specimen_id) ??
          matchZAnatomyToSpecimenId(zaName);
        onHover(specId, zaName);
      },
      onPointerOut: (e: { stopPropagation: () => void }) => {
        e.stopPropagation();
        onHover(null, null);
      },
    }),
    [visible, onSelect, onHover]
  );

  if (failed) {
    return <>{fallback}</>;
  }

  if (!sceneRoot || !transform) return null;

  return (
    <group
      name={`zanatomy-layer-${styleKey}`}
      position={explodeOffset}
      {...memoizedGroupProps}
    >
      <group scale={transform.scale} position={transform.offset}>
        <primitive object={sceneRoot} />
      </group>
    </group>
  );
});
