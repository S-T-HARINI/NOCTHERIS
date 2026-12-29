"use client";

import React, { Suspense, useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { Expand, Layers, RotateCcw, Scissors } from "lucide-react";
import { WebGLCanvasWrapper } from "@/components/three/WebGLCanvasWrapper";
import { LightingRig } from "@/components/three/LightingRig";
import { CameraController } from "@/components/three/CameraController";
import { ProceduralSpecimenMesh } from "./ProceduralSpecimenMesh";
import { FemurMicroLevelMesh } from "./FemurMicroLevelMesh";
import { loadGLTFAsset } from "@/lib/assets/gltf-loader";
import { getZAnatomyObjectName } from "@/lib/assets/zanatomy-alignment";
import {
  getZAnatomySystemForSpecimen,
  matchZAnatomyToSpecimenId,
  ZANATOMY_MODEL_URLS,
} from "@/lib/assets/zanatomy-mapper";
import {
  createBonePBRMaps,
  createMusclePBRMaps,
  createTissuePBRMaps,
} from "@/lib/assets/procedural-pbr-textures";
import { ProvenanceBadge } from "@/components/ui/ProvenanceBadge";
import { ViewerSkeleton } from "@/components/ui/Skeleton";
import { Button } from "@/components/ui/Button";
import { Slider } from "@/components/ui/Slider";
import type { AssetProvenanceKind } from "@/types/anatomy";

interface SpecimenPartRecord {
  mesh: THREE.Mesh;
  mat: THREE.MeshStandardMaterial;
  origPos: THREE.Vector3;
  explodeDir: THREE.Vector3;
  isShell: boolean;
  baseOpacity: number;
  name: string;
}

interface MultiPartConfig {
  url: string;
  match: (lower: string) => boolean;
  colorAndRole: (lower: string) => {
    color: string;
    roughness: number;
    isShell?: boolean;
    baseOpacity?: number;
    anchor?: boolean;
    explode?: [number, number, number];
  };
}

function getMultiPartConfig(specimenId: string): MultiPartConfig | null {
  if (
    specimenId === "lungs" ||
    specimenId === "bronchial-tree" ||
    specimenId === "trachea" ||
    specimenId === "bronchi" ||
    specimenId === "larynx"
  ) {
    return {
      url: ZANATOMY_MODEL_URLS.visceral,
      match: (l) =>
        (l.includes("lobe of") && l.includes("lung")) ||
        l.includes("bronch") ||
        l.includes("trachea") ||
        l.includes("larynx") ||
        l.includes("epiglottis"),
      colorAndRole: (l) => {
        if (l.includes("bronch") || l.includes("trachea") || l.includes("larynx") || l.includes("epiglottis")) {
          return { color: "#c2dff0", roughness: 0.34, anchor: true };
        }
        const y = l.includes("superior") ? 0.25 : l.includes("inferior") ? -0.25 : 0;
        const z = l.includes("middle") ? 0.25 : l.includes("superior") ? 0.12 : -0.05;
        return {
          color: "#d48a8e",
          roughness: 0.44,
          isShell: true,
          explode: [0, y, z],
        };
      },
    };
  }

  if (specimenId === "heart" || specimenId === "aorta" || specimenId === "coronary-arteries") {
    return {
      url: ZANATOMY_MODEL_URLS.cardiovascular,
      match: (l) =>
        /^(left|right)\s+(ventricle|atrium)$/.test(l) ||
        l.includes("auricle of") ||
        l.includes("leaflet") ||
        l.includes("cusp") ||
        l.includes("valve") ||
        l.includes("papillary") ||
        l.includes("ascending aorta") ||
        l.includes("aortic arch") ||
        l.includes("pulmonary trunk") ||
        l.includes("superior vena cava") ||
        l.includes("inferior vena cava (thoracic") ||
        l.includes("interventricular artery") ||
        l.includes("circumflex artery of heart") ||
        l.includes("coronary sinus"),
      colorAndRole: (l) => {
        if (l.includes("leaflet") || l.includes("cusp") || l.includes("valve")) {
          return { color: "#f0ead9", roughness: 0.26, anchor: true };
        }
        if (l.includes("papillary")) {
          return { color: "#c94c57", roughness: 0.32, anchor: true };
        }
        if (/^(left|right)\s+(ventricle|atrium)$/.test(l) || l.includes("auricle of")) {
          return { color: "#9e2b36", roughness: 0.28, isShell: true };
        }
        if (l.includes("vena cava") || l.includes("coronary sinus")) {
          return { color: "#2e6fd9", roughness: 0.28 };
        }
        return { color: "#dc3545", roughness: 0.26 };
      },
    };
  }

  if (specimenId === "liver" || specimenId === "gallbladder") {
    return {
      url: ZANATOMY_MODEL_URLS.visceral,
      match: (l) =>
        l === "liver" ||
        l.includes("segment of liver") ||
        l.includes("gallbladder") ||
        l.includes("bile duct") ||
        l.includes("hepatic duct") ||
        l.includes("cystic duct"),
      colorAndRole: (l) => {
        if (l === "liver") {
          return { color: "#6e2c22", roughness: 0.28, isShell: true };
        }
        if (l.includes("gallbladder")) {
          return { color: "#3f8554", roughness: 0.28 };
        }
        if (l.includes("duct")) {
          return { color: "#64b072", roughness: 0.32, anchor: true };
        }
        return { color: "#8c3d30", roughness: 0.34 };
      },
    };
  }

  if (specimenId === "kidney" || specimenId === "ureter") {
    return {
      url: ZANATOMY_MODEL_URLS.visceral,
      match: (l) =>
        l.includes("kidney") ||
        l.includes("renal pelvis") ||
        l.includes("ureter") ||
        l.includes("suprarenal"),
      colorAndRole: (l) => {
        if (l.includes("renal pelvis") || l.includes("ureter")) {
          return { color: "#dfceb0", roughness: 0.35, anchor: true };
        }
        if (l.includes("suprarenal")) {
          return { color: "#c78b4a", roughness: 0.4 };
        }
        return { color: "#7f3b49", roughness: 0.32, isShell: true };
      },
    };
  }

  if (specimenId === "pancreas") {
    return {
      url: ZANATOMY_MODEL_URLS.visceral,
      match: (l) => l.includes("pancreas") || l.includes("pancreatic duct"),
      colorAndRole: (l) => {
        if (l.includes("duct")) {
          return { color: "#edf3dc", roughness: 0.28, anchor: true };
        }
        return { color: "#d9a966", roughness: 0.42, isShell: true };
      },
    };
  }

  if (specimenId === "brain") {
    return {
      url: ZANATOMY_MODEL_URLS.nervous,
      match: (l) =>
        l.includes("cerebr") ||
        l.includes("cerebell") ||
        l.includes("gyrus") ||
        l.includes("cortex") ||
        l.includes("frontal lobe") ||
        l.includes("parietal lobe") ||
        l.includes("temporal lobe") ||
        l.includes("occipital lobe") ||
        l.includes("ventricle") ||
        l.includes("hippocamp") ||
        l.includes("midbrain") ||
        l.includes("pons") ||
        l.includes("medulla") ||
        l.includes("thalam") ||
        l.includes("falx"),
      colorAndRole: (l) => {
        if (l.includes("ventricle")) {
          return { color: "#7bd5f5", roughness: 0.24, anchor: true };
        }
        if (l.includes("hippocamp")) {
          return { color: "#e8a27a", roughness: 0.34, anchor: true };
        }
        if (l.includes("midbrain") || l.includes("pons") || l.includes("medulla") || l.includes("thalam")) {
          return { color: "#e4cfa8", roughness: 0.36, anchor: true };
        }
        if (l.includes("cerebell")) {
          return { color: "#cf9e87", roughness: 0.42 };
        }
        if (l.includes("falx")) {
          return { color: "#c9c0ab", roughness: 0.48, isShell: true, baseOpacity: 0.4 };
        }
        return { color: "#dfb997", roughness: 0.38, isShell: true };
      },
    };
  }

  return null;
}

function ZAnatomyExtractedSpecimen({
  specimenId,
  system,
  crossSection,
  clipOffset,
  explodeFactor,
  peelShells,
  onStatus,
}: {
  specimenId: string;
  system: string;
  crossSection: boolean;
  clipOffset: number;
  explodeFactor: number;
  peelShells: boolean;
  onStatus: (found: boolean, partCount: number) => void;
}) {
  const [group, setGroup] = useState<THREE.Group | null>(null);
  const partsRef = useRef<SpecimenPartRecord[]>([]);

  const clippingPlanes = useMemo(() => {
    if (!crossSection) return [];
    return [new THREE.Plane(new THREE.Vector3(0, 0, -1), clipOffset * 0.32)];
  }, [crossSection, clipOffset]);

  useEffect(() => {
    let active = true;
    const multiConfig = getMultiPartConfig(specimenId);
    const targetInfo = multiConfig
      ? { url: multiConfig.url }
      : getZAnatomySystemForSpecimen(system, specimenId);

    if (!targetInfo) {
      onStatus(false, 0);
      return;
    }

    loadGLTFAsset(targetInfo.url).then((gltf) => {
      if (!active || !gltf) {
        onStatus(false, 0);
        return;
      }

      const matches: THREE.Mesh[] = [];
      gltf.scene.updateMatrixWorld(true);
      gltf.scene.traverse((obj) => {
        if (!(obj instanceof THREE.Mesh)) return;
        const zaName = getZAnatomyObjectName(obj);
        const lower = zaName.toLowerCase();
        if (multiConfig) {
          if (multiConfig.match(lower)) matches.push(obj);
        } else {
          const matchedId = matchZAnatomyToSpecimenId(zaName);
          if (matchedId === specimenId) matches.push(obj);
        }
      });

      if (matches.length === 0) {
        onStatus(false, 0);
        return;
      }

      const container = new THREE.Group();
      const parts: SpecimenPartRecord[] = [];

      const pbr =
        system === "skeletal"
          ? createBonePBRMaps()
          : system === "muscular"
          ? createMusclePBRMaps()
          : createTissuePBRMaps();

      // Compute raw centroid across matched parts AND unified centroid per zaName
      // so multi-primitive organs/lobes (e.g., 5 lung lobes) move together cleanly!
      const rawBox = new THREE.Box3();
      const rawTemp = new THREE.Box3();
      const byNameBoxes = new Map<string, THREE.Box3>();
      for (const m of matches) {
        const z = getZAnatomyObjectName(m);
        rawTemp.setFromObject(m);
        rawBox.union(rawTemp);
        const existing = byNameBoxes.get(z);
        if (existing) {
          existing.union(rawTemp);
        } else {
          byNameBoxes.set(z, rawTemp.clone());
        }
      }
      const rawCenter = new THREE.Vector3();
      const rawSize = new THREE.Vector3();
      rawBox.getCenter(rawCenter);
      rawBox.getSize(rawSize);
      const maxDim = Math.max(0.001, rawSize.x, rawSize.y, rawSize.z);
      const normScale = 0.56 / maxDim;

      for (const src of matches) {
        const zaName = getZAnatomyObjectName(src);
        const lower = zaName.toLowerCase();
        const clone = src.clone(false);
        clone.geometry = src.geometry;
        src.matrixWorld.decompose(clone.position, clone.quaternion, clone.scale);

        const baseMat = (
          Array.isArray(src.material) ? src.material[0] : src.material
        ) as THREE.MeshStandardMaterial;

        const cfg = multiConfig ? multiConfig.colorAndRole(lower) : null;
        const fallbackColor =
          system === "nervous"
            ? "#efd160"
            : system === "cardiovascular"
            ? "#dc3545"
            : system === "muscular"
            ? "#a8383b"
            : system === "skeletal"
            ? "#e8e0cc"
            : baseMat?.color?.clone() ?? "#c88462";

        const mat = new THREE.MeshStandardMaterial({
          color: cfg ? cfg.color : fallbackColor,
          roughness: cfg ? cfg.roughness : system === "cardiovascular" ? 0.3 : 0.44,
          metalness: 0.05,
          bumpMap: pbr.bumpMap,
          bumpScale: system === "skeletal" ? 0.004 : 0.002,
          side: THREE.DoubleSide,
        });
        clone.material = mat;
        clone.castShadow = true;
        clone.receiveShadow = true;

        // Per-part outward explosion direction computed from unified zaName box
        const groupBox = byNameBoxes.get(zaName) ?? rawTemp.setFromObject(src);
        const partCenter = new THREE.Vector3();
        groupBox.getCenter(partCenter);
        const dir = partCenter.clone().sub(rawCenter);
        if (cfg?.anchor) {
          dir.set(0, 0, 0);
        } else {
          if (dir.lengthSq() < 1e-8) {
            dir.set(0, 0, 0);
          } else {
            dir.normalize().multiplyScalar(maxDim * 0.52);
          }
          if (cfg?.explode) {
            dir.x += cfg.explode[0] * maxDim * 0.45;
            dir.y += cfg.explode[1] * maxDim * 0.45;
            dir.z += cfg.explode[2] * maxDim * 0.45;
          }
        }

        container.add(clone);
        parts.push({
          mesh: clone,
          mat,
          origPos: clone.position.clone(),
          explodeDir: dir,
          isShell: Boolean(cfg?.isShell),
          baseOpacity: cfg?.baseOpacity ?? 1,
          name: zaName,
        });
      }

      const wrapper = new THREE.Group();
      container.position.set(-rawCenter.x, -rawCenter.y, -rawCenter.z);
      wrapper.add(container);
      wrapper.scale.setScalar(normScale);

      partsRef.current = parts;
      setGroup(wrapper);
      onStatus(true, parts.length);
    });

    return () => {
      active = false;
      partsRef.current.forEach((p) => p.mat.dispose());
      partsRef.current = [];
    };
  }, [specimenId, system, onStatus]);

  useEffect(() => {
    const parts = partsRef.current;
    const hasClip = clippingPlanes.length > 0;
    for (const p of parts) {
      p.mesh.position.copy(p.origPos).addScaledVector(p.explodeDir, explodeFactor);
      const effOp = p.isShell && peelShells ? Math.min(p.baseOpacity, 0.2) : p.baseOpacity;
      p.mat.opacity = effOp;
      p.mat.transparent = effOp < 0.99;
      p.mat.depthWrite = effOp >= 0.55;
      p.mat.clippingPlanes = hasClip ? clippingPlanes : null;
      p.mat.needsUpdate = true;
    }
  }, [group, explodeFactor, peelShells, clippingPlanes]);

  if (!group) return null;
  return <primitive object={group} />;
}

export interface SpecimenCanvasProps {
  specimenId?: string;
  system?: string;
  proceduralKey: string;
  provenanceKind: AssetProvenanceKind;
  validated?: boolean;
  defaultCameraPosition?: [number, number, number];
  defaultTarget?: [number, number, number];
  supportsCrossSection?: boolean;
  highlightedSubdivision?: string | null;
  focusTarget?: [number, number, number] | null;
  focusOffset?: [number, number, number] | null;
  microOverrideMode?: "osteon" | "cells" | "matrix" | null;
  heightClass?: string;
}

export function SpecimenCanvas({
  specimenId,
  system,
  proceduralKey,
  provenanceKind,
  validated = false,
  defaultCameraPosition = [0.28, 0.14, 0.85],
  defaultTarget = [0, 0, 0],
  supportsCrossSection = false,
  highlightedSubdivision = null,
  focusTarget = null,
  focusOffset = null,
  microOverrideMode = null,
  heightClass = "h-[420px] sm:h-[480px]",
}: SpecimenCanvasProps) {
  const [crossSection, setCrossSection] = useState(false);
  const [clipOffset, setClipOffset] = useState(0);
  const [explodeFactor, setExplodeFactor] = useState(0);
  const [peelShells, setPeelShells] = useState(false);
  const [resetTick, setResetTick] = useState(0);
  const [hasRealMesh, setHasRealMesh] = useState<boolean>(false);
  const [partCount, setPartCount] = useState<number>(0);

  const tryRealZAnatomy =
    Boolean(specimenId && system) && !microOverrideMode && !highlightedSubdivision;

  const isMultiPart = partCount > 1;
  const hasShells =
    specimenId === "lungs" ||
    specimenId === "bronchial-tree" ||
    specimenId === "trachea" ||
    specimenId === "heart" ||
    specimenId === "liver" ||
    specimenId === "kidney" ||
    specimenId === "pancreas" ||
    specimenId === "brain";

  const desiredTarget: [number, number, number] = focusTarget ?? defaultTarget;
  const desiredPos: [number, number, number] = focusTarget
    ? [
        focusTarget[0] + (focusOffset?.[0] ?? 0.22),
        focusTarget[1] + (focusOffset?.[1] ?? 0.08),
        focusTarget[2] + (focusOffset?.[2] ?? 0.36),
      ]
    : defaultCameraPosition;

  const revision =
    resetTick +
    (focusTarget ? Math.round((focusTarget[0] + focusTarget[1]) * 1000) + 1 : 0);

  const handleStatus = React.useCallback((found: boolean, count: number) => {
    setHasRealMesh(found);
    setPartCount(count);
  }, []);

  return (
    <div
      className={`relative w-full overflow-hidden rounded-2xl border border-corvant-border bg-corvant-bg ${heightClass}`}
    >
      <Suspense fallback={<ViewerSkeleton label="Loading 3D specimen viewport..." />}>
        <WebGLCanvasWrapper
          cameraPosition={defaultCameraPosition}
          fov={42}
          localClippingEnabled={true}
          ariaLabel="Interactive 3D anatomical specimen viewport"
        >
          <LightingRig showFloor={false} />
          <CameraController
            desiredPosition={desiredPos}
            desiredTarget={desiredTarget}
            revision={revision}
            minDistance={0.18}
            maxDistance={2.8}
          />
          {microOverrideMode ? (
            <FemurMicroLevelMesh mode={microOverrideMode} />
          ) : tryRealZAnatomy ? (
            <>
              <ZAnatomyExtractedSpecimen
                specimenId={specimenId!}
                system={system!}
                crossSection={crossSection}
                clipOffset={clipOffset}
                explodeFactor={explodeFactor}
                peelShells={peelShells}
                onStatus={handleStatus}
              />
              {!hasRealMesh && (
                <ProceduralSpecimenMesh
                  proceduralKey={proceduralKey}
                  crossSection={crossSection}
                  highlightedSubdivision={highlightedSubdivision}
                />
              )}
            </>
          ) : (
            <ProceduralSpecimenMesh
              proceduralKey={proceduralKey}
              crossSection={crossSection}
              highlightedSubdivision={highlightedSubdivision}
            />
          )}
        </WebGLCanvasWrapper>
      </Suspense>

      <div className="pointer-events-none absolute left-3 top-3 flex flex-wrap gap-2">
        <div className="pointer-events-auto">
          <ProvenanceBadge
            kind={tryRealZAnatomy && hasRealMesh ? "licensed_dataset" : provenanceKind}
            validated={tryRealZAnatomy && hasRealMesh ? true : validated}
          />
        </div>
        {tryRealZAnatomy && hasRealMesh && (
          <span className="rounded-full border border-teal-500/35 bg-teal-500/15 px-2.5 py-0.5 text-[10px] text-teal-300 backdrop-blur">
            Z-Anatomy Real Mesh · {partCount} {partCount === 1 ? "part" : "parts"}
          </span>
        )}
      </div>

      <div className="pointer-events-none absolute bottom-3 inset-x-3 flex flex-col gap-2">
        {(crossSection || (isMultiPart && explodeFactor > 0)) && !microOverrideMode && (
          <div className="pointer-events-auto mx-auto flex w-full max-w-md flex-wrap items-center gap-3 rounded-xl border border-corvant-border bg-corvant-bg/85 px-3 py-2 backdrop-blur">
            {crossSection && (
              <div className="flex min-w-[140px] flex-1 items-center gap-2">
                <span className="text-[10px] uppercase tracking-wider text-corvant-muted">
                  Slice
                </span>
                <Slider
                  value={clipOffset}
                  min={-0.95}
                  max={0.95}
                  step={0.02}
                  onChange={setClipOffset}
                  ariaLabel="Cross-section clipping plane offset"
                />
              </div>
            )}
            {isMultiPart && explodeFactor > 0 && (
              <div className="flex min-w-[140px] flex-1 items-center gap-2">
                <span className="text-[10px] uppercase tracking-wider text-corvant-muted">
                  Explode
                </span>
                <Slider
                  value={explodeFactor}
                  min={0}
                  max={1}
                  step={0.01}
                  onChange={setExplodeFactor}
                  ariaLabel="Explode specimen subparts"
                />
                <span className="w-8 text-right font-mono text-[10px] text-corvant-cyan">
                  {Math.round(explodeFactor * 100)}%
                </span>
              </div>
            )}
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="hidden rounded-full border border-corvant-border bg-corvant-bg/80 px-3 py-1 text-[10px] text-corvant-muted backdrop-blur sm:block">
            Drag to rotate · Scroll to zoom · Right-drag to pan
          </p>
          <div className="pointer-events-auto ml-auto flex flex-wrap items-center gap-1.5">
            {isMultiPart && hasRealMesh && !microOverrideMode && (
              <Button
                size="sm"
                variant={explodeFactor > 0.05 ? "primary" : "secondary"}
                onClick={() => setExplodeFactor((v) => (v > 0.05 ? 0 : 0.65))}
              >
                <Expand className="h-3.5 w-3.5" />
                {explodeFactor > 0.05 ? "Reassemble" : "Explode Parts"}
              </Button>
            )}
            {hasShells && hasRealMesh && !microOverrideMode && (
              <Button
                size="sm"
                variant={peelShells ? "primary" : "secondary"}
                onClick={() => setPeelShells((v) => !v)}
              >
                <Layers className="h-3.5 w-3.5" />
                {peelShells ? "Interiors Revealed" : "Peel Outer Lobes"}
              </Button>
            )}
            {(supportsCrossSection || hasRealMesh) && !microOverrideMode && (
              <Button
                size="sm"
                variant={crossSection ? "primary" : "secondary"}
                onClick={() => setCrossSection((v) => !v)}
              >
                <Scissors className="h-3.5 w-3.5" />
                {crossSection ? "Cutaway Active" : "Cross-Section"}
              </Button>
            )}
            <Button
              size="sm"
              variant="secondary"
              onClick={() => {
                setResetTick((t) => t + 1);
                setExplodeFactor(0);
                setPeelShells(false);
                setCrossSection(false);
                setClipOffset(0);
              }}
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Reset View
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
