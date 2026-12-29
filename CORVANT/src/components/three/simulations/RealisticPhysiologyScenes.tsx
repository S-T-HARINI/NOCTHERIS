"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { loadGLTFAsset } from "@/lib/assets/gltf-loader";
import {
  getSharedZAnatomyTransform,
  getZAnatomyObjectName,
  type ZAnatomyTransform,
} from "@/lib/assets/zanatomy-alignment";
import { ZANATOMY_MODEL_URLS } from "@/lib/assets/zanatomy-mapper";
import {
  createMembranePBRMaps,
  createMusclePBRMaps,
  createTissuePBRMaps,
} from "@/lib/assets/procedural-pbr-textures";

interface PartEntry {
  mesh: THREE.Mesh;
  mat: THREE.MeshStandardMaterial;
  role: string;
  origScale: THREE.Vector3;
  origPos: THREE.Vector3;
}

function normalizeExtractedGroup(
  container: THREE.Group,
  targetSize = 0.62
): { wrapper: THREE.Group; center: THREE.Vector3; scale: number } {
  const box = new THREE.Box3().setFromObject(container);
  const center = new THREE.Vector3();
  const size = new THREE.Vector3();
  box.getCenter(center);
  box.getSize(size);
  const maxDim = Math.max(0.001, size.x, size.y, size.z);
  const scale = targetSize / maxDim;
  const wrapper = new THREE.Group();
  container.position.set(-center.x, -center.y, -center.z);
  wrapper.add(container);
  wrapper.scale.setScalar(scale);
  return { wrapper, center, scale };
}

/** Real Z-Anatomy Heart with translucent myocardium toggle revealing valves & papillary muscles */
export function RealisticCardiacCycleScene({ progress }: { progress: number }) {
  const [root, setRoot] = useState<THREE.Group | null>(null);
  const partsRef = useRef<PartEntry[]>([]);
  const containerRef = useRef<THREE.Group | null>(null);

  useEffect(() => {
    let active = true;
    loadGLTFAsset(ZANATOMY_MODEL_URLS.cardiovascular).then((gltf) => {
      if (!active || !gltf) return;
      gltf.scene.updateMatrixWorld(true);

      const container = new THREE.Group();
      const parts: PartEntry[] = [];
      const tissue = createTissuePBRMaps();

      gltf.scene.traverse((obj) => {
        if (!(obj instanceof THREE.Mesh)) return;
        const zaName = getZAnatomyObjectName(obj);
        const l = zaName.toLowerCase();

        const isValve = l.includes("leaflet") || l.includes("cusp") || l.includes("valve");
        const isPapillary = l.includes("papillary");
        const isAtrium = /^(left|right)\s+atrium$/.test(l) || l.includes("auricle of");
        const isVentricle = /^(left|right)\s+ventricle$/.test(l);
        const isCoronary =
          l.includes("interventricular artery") ||
          l.includes("circumflex artery of heart") ||
          l.includes("coronary sinus");
        const isGreatVessel =
          l.includes("ascending aorta") ||
          l.includes("aortic arch") ||
          l.includes("pulmonary trunk") ||
          l.includes("superior vena cava") ||
          l.includes("inferior vena cava (thoracic");

        if (!isValve && !isPapillary && !isAtrium && !isVentricle && !isCoronary && !isGreatVessel) {
          return;
        }

        const clone = obj.clone(false);
        clone.geometry = obj.geometry;
        obj.matrixWorld.decompose(clone.position, clone.quaternion, clone.scale);

        const isVein = l.includes("vena cava") || l.includes("coronary sinus");
        const color = isValve
          ? "#f2ebda"
          : isPapillary
          ? "#c94c57"
          : isVein
          ? "#2e6fd9"
          : isAtrium || isVentricle
          ? "#9e2a35"
          : "#e03546";

        const isWall = isAtrium || isVentricle;
        const mat = new THREE.MeshStandardMaterial({
          color,
          roughness: isValve ? 0.25 : 0.3,
          metalness: 0.05,
          transparent: isWall,
          opacity: isWall ? 0.38 : 1.0,
          depthWrite: !isWall,
          bumpMap: tissue.bumpMap,
          bumpScale: 0.002,
          side: THREE.DoubleSide,
        });

        clone.material = mat;
        container.add(clone);
        parts.push({
          mesh: clone,
          mat,
          role: isAtrium ? "atrium" : isVentricle ? "ventricle" : isValve ? "valve" : "other",
          origScale: clone.scale.clone(),
          origPos: clone.position.clone(),
        });
      });

      if (parts.length === 0) return;
      const { wrapper } = normalizeExtractedGroup(container, 0.72);
      partsRef.current = parts;
      containerRef.current = wrapper;
      setRoot(wrapper);
    });

    return () => {
      active = false;
      partsRef.current.forEach((p) => p.mat.dispose());
      partsRef.current = [];
    };
  }, []);

  useEffect(() => {
    const phase = progress * Math.PI * 2;
    const atrialPulse = 1 + Math.max(0, Math.sin(phase)) * -0.07;
    const ventPulse = 1 + Math.max(0, Math.sin(phase - 0.85)) * -0.095;
    const valveOpen = Math.max(0, Math.sin(phase - 0.5));

    for (const p of partsRef.current) {
      if (p.role === "atrium") {
        p.mesh.scale.copy(p.origScale).multiplyScalar(atrialPulse);
      } else if (p.role === "ventricle") {
        p.mesh.scale.copy(p.origScale).multiplyScalar(ventPulse);
      } else if (p.role === "valve") {
        p.mat.emissive.set("#f5ecd7");
        p.mat.emissiveIntensity = 0.08 + valveOpen * 0.25;
      }
    }
    if (containerRef.current) {
      containerRef.current.rotation.y = Math.sin(phase * 0.25) * 0.35;
    }
  }, [progress]);

  if (!root) return null;
  return <primitive object={root} />;
}

/** Real Z-Anatomy Lungs + Full Segmental Bronchi + Diaphragm + Ghosted Rib Cage */
export function RealisticBreathingScene({ progress }: { progress: number }) {
  const [root, setRoot] = useState<THREE.Group | null>(null);
  const lobesRef = useRef<PartEntry[]>([]);
  const diaphragmRef = useRef<THREE.Mesh[]>([]);
  const ribRef = useRef<THREE.Group | null>(null);

  useEffect(() => {
    let active = true;
    Promise.all([
      loadGLTFAsset(ZANATOMY_MODEL_URLS.visceral),
      loadGLTFAsset(ZANATOMY_MODEL_URLS.muscular),
      loadGLTFAsset(ZANATOMY_MODEL_URLS.skeletal),
      getSharedZAnatomyTransform(),
    ]).then(([visGltf, musGltf, skelGltf, transform]: [
      Awaited<ReturnType<typeof loadGLTFAsset>>,
      Awaited<ReturnType<typeof loadGLTFAsset>>,
      Awaited<ReturnType<typeof loadGLTFAsset>>,
      ZAnatomyTransform,
    ]) => {
      if (!active || !visGltf) return;

      const master = new THREE.Group();
      const lobes: PartEntry[] = [];
      const diaphs: THREE.Mesh[] = [];
      const tissue = createTissuePBRMaps();

      // Thoracic center in normalized CORVANT space is ~[0, 1.32, 0]
      const applyNorm = (src: THREE.Mesh, mat: THREE.Material): THREE.Mesh => {
        const clone = src.clone(false);
        clone.geometry = src.geometry;
        src.updateMatrixWorld(true);
        const m = new THREE.Matrix4().copy(src.matrixWorld);
        const scaleMat = new THREE.Matrix4().makeScale(
          transform.scale,
          transform.scale,
          transform.scale
        );
        const offMat = new THREE.Matrix4().makeTranslation(
          transform.offset[0],
          transform.offset[1] - 1.29,
          transform.offset[2]
        );
        m.premultiply(scaleMat).premultiply(offMat);
        m.decompose(clone.position, clone.quaternion, clone.scale);
        clone.material = mat;
        return clone;
      };

      // Visceral: Trachea + ALL segmental bronchi (solid) + 5 Lung lobes (translucent)
      visGltf.scene.traverse((obj) => {
        if (!(obj instanceof THREE.Mesh)) return;
        const l = getZAnatomyObjectName(obj).toLowerCase();
        const isAirway =
          l.includes("bronch") ||
          l.includes("trachea") ||
          l.includes("larynx") ||
          l.includes("epiglottis");
        const isLobe = l.includes("lobe of") && l.includes("lung");
        if (!isAirway && !isLobe) return;

        const mat = new THREE.MeshStandardMaterial({
          color: isAirway ? "#c2e2f2" : "#d48a8e",
          roughness: isAirway ? 0.34 : 0.44,
          metalness: 0.04,
          transparent: isLobe,
          opacity: isLobe ? 0.28 : 1.0,
          depthWrite: isAirway,
          emissive: isAirway ? new THREE.Color("#6bb8db") : new THREE.Color("#000000"),
          emissiveIntensity: isAirway ? 0.16 : 0,
          bumpMap: tissue.bumpMap,
          bumpScale: 0.002,
          side: THREE.DoubleSide,
        });
        const mesh = applyNorm(obj, mat);
        master.add(mesh);
        if (isLobe) {
          lobes.push({
            mesh,
            mat,
            role: "lobe",
            origScale: mesh.scale.clone(),
            origPos: mesh.position.clone(),
          });
        }
      });

      // Diaphragm
      if (musGltf) {
        musGltf.scene.traverse((obj) => {
          if (!(obj instanceof THREE.Mesh)) return;
          const l = getZAnatomyObjectName(obj).toLowerCase();
          if (!l.includes("diaphragm")) return;
          const mat = new THREE.MeshStandardMaterial({
            color: "#b8454c",
            roughness: 0.42,
            metalness: 0.04,
            side: THREE.DoubleSide,
          });
          const mesh = applyNorm(obj, mat);
          master.add(mesh);
          diaphs.push(mesh);
        });
      }

      // Ghosted rib cage
      const ribGroup = new THREE.Group();
      if (skelGltf) {
        skelGltf.scene.traverse((obj) => {
          if (!(obj instanceof THREE.Mesh)) return;
          const l = getZAnatomyObjectName(obj).toLowerCase();
          if (!l.includes("rib") && !l.includes("sternum") && !l.includes("costal")) return;
          const mat = new THREE.MeshStandardMaterial({
            color: "#e2ddd0",
            transparent: true,
            opacity: 0.22,
            depthWrite: false,
            roughness: 0.5,
            side: THREE.DoubleSide,
          });
          ribGroup.add(applyNorm(obj, mat));
        });
      }
      master.add(ribGroup);

      // Scale nicely for physiology viewport
      master.scale.setScalar(1.38);
      master.position.y = 0.04;
      lobesRef.current = lobes;
      diaphragmRef.current = diaphs;
      ribRef.current = ribGroup;
      setRoot(master);
    });

    return () => {
      active = false;
      lobesRef.current.forEach((p) => p.mat.dispose());
      lobesRef.current = [];
    };
  }, []);

  useEffect(() => {
    const inhale = 0.5 - 0.5 * Math.cos(progress * Math.PI * 2);
    for (const p of lobesRef.current) {
      p.mesh.scale.set(
        p.origScale.x * (1 + inhale * 0.09),
        p.origScale.y * (1 + inhale * 0.07),
        p.origScale.z * (1 + inhale * 0.09)
      );
    }
    for (const d of diaphragmRef.current) {
      d.position.y = -inhale * 0.032;
    }
    if (ribRef.current) {
      ribRef.current.scale.set(1 + inhale * 0.04, 1, 1 + inhale * 0.05);
    }
  }, [progress]);

  if (!root) return null;
  return <primitive object={root} />;
}

/** Real Z-Anatomy Heart & Systemic Vessels with oxygenated/deoxygenated flow pulses */
export function RealisticBloodCirculationScene({ progress }: { progress: number }) {
  const [root, setRoot] = useState<THREE.Group | null>(null);
  const pulseRef = useRef<THREE.Mesh | null>(null);
  const venousPulseRef = useRef<THREE.Mesh | null>(null);

  useEffect(() => {
    let active = true;
    loadGLTFAsset(ZANATOMY_MODEL_URLS.cardiovascular).then((gltf) => {
      if (!active || !gltf) return;
      gltf.scene.updateMatrixWorld(true);
      const container = new THREE.Group();

      gltf.scene.traverse((obj) => {
        if (!(obj instanceof THREE.Mesh)) return;
        const l = getZAnatomyObjectName(obj).toLowerCase();
        const isCore =
          l.includes("aorta") ||
          l.includes("vena cava") ||
          l.includes("pulmonary trunk") ||
          l.includes("ventricle") ||
          l.includes("atrium") ||
          l.includes("carotid") ||
          l.includes("iliac") ||
          l.includes("jugular") ||
          l.includes("subclavian");
        if (!isCore) return;
        const clone = obj.clone(false);
        clone.geometry = obj.geometry;
        obj.matrixWorld.decompose(clone.position, clone.quaternion, clone.scale);
        const isVein = l.includes("vena") || l.includes("jugular");
        clone.material = new THREE.MeshStandardMaterial({
          color: isVein ? "#2f6ee0" : "#d93645",
          roughness: 0.28,
          metalness: 0.06,
          transparent: true,
          opacity: l.includes("ventricle") || l.includes("atrium") ? 0.65 : 0.85,
          side: THREE.DoubleSide,
        });
        container.add(clone);
      });

      const { wrapper } = normalizeExtractedGroup(container, 0.88);
      setRoot(wrapper);
    });
    return () => {
      active = false;
    };
  }, []);

  const t = progress;
  const artY = 0.04 + Math.cos(t * Math.PI * 2) * 0.28;
  const veinY = 0.04 - Math.cos(t * Math.PI * 2) * 0.28;

  return (
    <group>
      {root && <primitive object={root} />}
      <mesh ref={pulseRef} position={[0.04, artY, 0.05]}>
        <sphereGeometry args={[0.022, 16, 16]} />
        <meshStandardMaterial color="#ff5c6c" emissive="#ef4444" emissiveIntensity={1.6} />
      </mesh>
      <mesh ref={venousPulseRef} position={[-0.04, veinY, 0.05]}>
        <sphereGeometry args={[0.022, 16, 16]} />
        <meshStandardMaterial color="#60a5fa" emissive="#2563eb" emissiveIntensity={1.6} />
      </mesh>
    </group>
  );
}

/** Real Z-Anatomy Kidney + Renal Pelvis + Ureter + Adrenal with cutaway clipping */
export function RealisticKidneyFiltrationScene({ progress }: { progress: number }) {
  const [root, setRoot] = useState<THREE.Group | null>(null);
  const clipPlane = useMemo(() => new THREE.Plane(new THREE.Vector3(0, 0, -1), 0.01), []);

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
        if (
          !(
            l.includes("kidney.r") ||
            l.includes("renal pelvis.r") ||
            l.includes("ureter.r") ||
            l.includes("suprarenal gland.r")
          )
        ) {
          return;
        }
        const clone = obj.clone(false);
        clone.geometry = obj.geometry;
        obj.matrixWorld.decompose(clone.position, clone.quaternion, clone.scale);
        const isKidney = l.includes("kidney");
        clone.material = new THREE.MeshStandardMaterial({
          color: isKidney
            ? "#823c4a"
            : l.includes("suprarenal")
            ? "#c98b49"
            : "#e3d3b4",
          roughness: 0.34,
          bumpMap: tissue.bumpMap,
          bumpScale: 0.002,
          clippingPlanes: isKidney ? [clipPlane] : undefined,
          side: THREE.DoubleSide,
        });
        container.add(clone);
      });

      const { wrapper } = normalizeExtractedGroup(container, 0.72);
      setRoot(wrapper);
    });
    return () => {
      active = false;
    };
  }, [clipPlane]);

  return (
    <group>
      {root && <primitive object={root} />}
      {[0, 1, 2, 3, 4].map((i) => {
        const p = (progress + i * 0.2) % 1;
        return (
          <mesh key={i} position={[0.02 + Math.sin(p * 6) * 0.02, 0.1 - p * 0.42, 0.04]}>
            <sphereGeometry args={[0.015, 14, 14]} />
            <meshStandardMaterial color="#fde047" emissive="#eab308" emissiveIntensity={1.2} />
          </mesh>
        );
      })}
    </group>
  );
}

/** High-detail PBR-textured Sarcomere / Muscle Contraction */
export function RealisticMuscleContractionScene({ progress }: { progress: number }) {
  const musclePbr = useMemo(() => createMusclePBRMaps(), []);
  const slide = 0.065 * (0.5 - 0.5 * Math.cos(progress * Math.PI * 2));

  return (
    <group name="realistic-sarcomere">
      {/* Z-discs */}
      <mesh position={[-0.38 + slide, 0, 0]} rotation={[0, Math.PI / 2, 0]}>
        <cylinderGeometry args={[0.24, 0.24, 0.028, 32]} />
        <meshPhysicalMaterial
          color="#38bdf8"
          roughness={0.35}
          clearcoat={0.45}
          bumpMap={musclePbr.bumpMap}
          bumpScale={0.006}
        />
      </mesh>
      <mesh position={[0.38 - slide, 0, 0]} rotation={[0, Math.PI / 2, 0]}>
        <cylinderGeometry args={[0.24, 0.24, 0.028, 32]} />
        <meshPhysicalMaterial
          color="#38bdf8"
          roughness={0.35}
          clearcoat={0.45}
          bumpMap={musclePbr.bumpMap}
          bumpScale={0.006}
        />
      </mesh>

      {/* Thick Myosin Filaments + cross-bridge heads */}
      {[-0.08, 0, 0.08].map((y) =>
        [-0.06, 0.06].map((z) => (
          <mesh key={`myo-${y}-${z}`} position={[0, y, z]} rotation={[0, 0, Math.PI / 2]}>
            <cylinderGeometry args={[0.022, 0.022, 0.42, 20]} />
            <meshPhysicalMaterial
              color="#c8353b"
              roughness={0.3}
              clearcoat={0.5}
              bumpMap={musclePbr.bumpMap}
              bumpScale={0.005}
            />
          </mesh>
        ))
      )}

      {/* Thin Actin Filaments sliding inward */}
      {[-0.12, -0.04, 0.04, 0.12].map((y) => (
        <React.Fragment key={`act-${y}`}>
          <mesh position={[-0.22 + slide, y, 0]} rotation={[0, 0, Math.PI / 2]}>
            <cylinderGeometry args={[0.009, 0.009, 0.32, 16]} />
            <meshPhysicalMaterial color="#f5e6c8" roughness={0.38} clearcoat={0.3} />
          </mesh>
          <mesh position={[0.22 - slide, y, 0]} rotation={[0, 0, Math.PI / 2]}>
            <cylinderGeometry args={[0.009, 0.009, 0.32, 16]} />
            <meshPhysicalMaterial color="#f5e6c8" roughness={0.38} clearcoat={0.3} />
          </mesh>
        </React.Fragment>
      ))}
    </group>
  );
}

/** High-detail PBR-textured Myelinated Axon / Saltatory Conduction */
export function RealisticNeuralImpulseScene({ progress }: { progress: number }) {
  const memPbr = useMemo(() => createMembranePBRMaps(), []);
  const pulseX = -0.42 + progress * 0.84;

  return (
    <group name="realistic-neural-impulse">
      {/* Core Axon */}
      <mesh rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[0.032, 0.032, 0.96, 28]} />
        <meshPhysicalMaterial
          color="#f0d365"
          roughness={0.3}
          clearcoat={0.55}
          bumpMap={memPbr.bumpMap}
          bumpScale={0.004}
        />
      </mesh>
      {/* Myelin Internodes separated by Nodes of Ranvier */}
      {[-0.32, -0.1, 0.12, 0.34].map((x, idx) => (
        <mesh key={idx} position={[x, 0, 0]} rotation={[0, 0, Math.PI / 2]}>
          <capsuleGeometry args={[0.068, 0.1, 16, 28]} />
          <meshPhysicalMaterial
            color="#d8e6f2"
            roughness={0.28}
            clearcoat={0.65}
            transparent
            opacity={0.78}
            bumpMap={memPbr.bumpMap}
            bumpScale={0.005}
          />
        </mesh>
      ))}
      {/* Depolarization Action Potential Wave */}
      <mesh position={[pulseX, 0, 0]}>
        <sphereGeometry args={[0.092, 24, 20]} />
        <meshBasicMaterial color="#22d3ee" transparent opacity={0.42} />
      </mesh>
    </group>
  );
}
