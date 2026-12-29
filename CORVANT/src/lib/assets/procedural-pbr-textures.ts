"use client";

import * as THREE from "three";

export interface PBRTextureSet {
  bumpMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
}

const cache = new Map<string, PBRTextureSet>();

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function makeFallbackTexture(value = 128): THREE.CanvasTexture {
  const data = new Uint8Array([value, value, value, 255]);
  const tex = new THREE.DataTexture(data, 1, 1);
  tex.needsUpdate = true;
  return tex as unknown as THREE.CanvasTexture;
}

function buildCanvasPair(
  key: string,
  size: number,
  drawFn: (bCtx: CanvasRenderingContext2D, rCtx: CanvasRenderingContext2D, size: number) => void,
  repeatX = 2,
  repeatY = 2
): PBRTextureSet {
  const existing = cache.get(key);
  if (existing) return existing;

  if (typeof document === "undefined") {
    const set: PBRTextureSet = {
      bumpMap: makeFallbackTexture(128),
      roughnessMap: makeFallbackTexture(180),
    };
    return set;
  }

  const bumpCanvas = document.createElement("canvas");
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const roughCanvas = document.createElement("canvas");
  roughCanvas.width = size;
  roughCanvas.height = size;

  const bCtx = bumpCanvas.getContext("2d");
  const rCtx = roughCanvas.getContext("2d");

  if (!bCtx || !rCtx) {
    return {
      bumpMap: makeFallbackTexture(128),
      roughnessMap: makeFallbackTexture(180),
    };
  }

  drawFn(bCtx, rCtx, size);

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(repeatX, repeatY);
  bumpMap.needsUpdate = true;

  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.repeat.set(repeatX, repeatY);
  roughnessMap.needsUpdate = true;

  const set: PBRTextureSet = { bumpMap, roughnessMap };
  cache.set(key, set);
  return set;
}

/**
 * Generates organic porous cortical/trabecular bone bump & roughness maps.
 * Cached in memory — zero external CDN fetches.
 */
export function createBonePBRMaps(): PBRTextureSet {
  return buildCanvasPair("bone", 256, (bCtx, rCtx, size) => {
    const rand = mulberry32(101);
    bCtx.fillStyle = "#b0b0b0";
    bCtx.fillRect(0, 0, size, size);
    rCtx.fillStyle = "#a8a8a8";
    rCtx.fillRect(0, 0, size, size);

    // Subtle lamellar striations
    for (let i = 0; i < 65; i++) {
      const y = rand() * size;
      const h = 1 + rand() * 3;
      const shade = 140 + Math.floor(rand() * 75);
      bCtx.fillStyle = `rgba(${shade},${shade},${shade},0.22)`;
      bCtx.fillRect(0, y, size, h);
    }

    // Haversian pores & micro-pits
    for (let i = 0; i < 950; i++) {
      const x = rand() * size;
      const y = rand() * size;
      const r = 0.6 + rand() * 2.2;
      const dark = 40 + Math.floor(rand() * 70);
      bCtx.fillStyle = `rgba(${dark},${dark},${dark},0.45)`;
      bCtx.beginPath();
      bCtx.arc(x, y, r, 0, Math.PI * 2);
      bCtx.fill();

      const rough = 165 + Math.floor(rand() * 70);
      rCtx.fillStyle = `rgba(${rough},${rough},${rough},0.35)`;
      rCtx.beginPath();
      rCtx.arc(x, y, r * 1.2, 0, Math.PI * 2);
      rCtx.fill();
    }
  });
}

/**
 * Generates anisotropic striated skeletal/cardiac muscle fiber bump & roughness maps.
 */
export function createMusclePBRMaps(): PBRTextureSet {
  return buildCanvasPair(
    "muscle",
    256,
    (bCtx, rCtx, size) => {
      const rand = mulberry32(202);
      bCtx.fillStyle = "#8a8a8a";
      bCtx.fillRect(0, 0, size, size);
      rCtx.fillStyle = "#888888";
      rCtx.fillRect(0, 0, size, size);

      // Longitudinal myofibril fascicle bundles
      for (let x = 0; x < size; x += 2) {
        const wave = Math.sin(x * 0.45) * 28 + (rand() - 0.5) * 40;
        const v = Math.max(30, Math.min(240, Math.round(135 + wave)));
        bCtx.fillStyle = `rgb(${v},${v},${v})`;
        bCtx.fillRect(x, 0, 2, size);

        const rv = Math.max(70, Math.min(200, Math.round(115 - wave * 0.35)));
        rCtx.fillStyle = `rgb(${rv},${rv},${rv})`;
        rCtx.fillRect(x, 0, 2, size);
      }

      // Cross-striated sarcomere Z-disc banding
      for (let y = 0; y < size; y += 6) {
        bCtx.fillStyle = "rgba(40,40,40,0.28)";
        bCtx.fillRect(0, y, size, 1.5);
        rCtx.fillStyle = "rgba(180,180,180,0.18)";
        rCtx.fillRect(0, y, size, 2);
      }
    },
    3,
    2
  );
}

/**
 * Generates translucent glossy cellular lipid bilayer / epithelial membrane bump & roughness maps.
 */
export function createMembranePBRMaps(): PBRTextureSet {
  return buildCanvasPair("membrane", 256, (bCtx, rCtx, size) => {
    const rand = mulberry32(303);
    bCtx.fillStyle = "#808080";
    bCtx.fillRect(0, 0, size, size);
    rCtx.fillStyle = "#555555";
    rCtx.fillRect(0, 0, size, size);

    // Organic cellular cobblestone undulation
    for (let i = 0; i < 240; i++) {
      const x = rand() * size;
      const y = rand() * size;
      const r = 6 + rand() * 14;
      const g = bCtx.createRadialGradient(x, y, r * 0.1, x, y, r);
      g.addColorStop(0, "rgba(220,220,220,0.32)");
      g.addColorStop(0.75, "rgba(120,120,120,0.12)");
      g.addColorStop(1, "rgba(40,40,40,0)");
      bCtx.fillStyle = g;
      bCtx.beginPath();
      bCtx.arc(x, y, r, 0, Math.PI * 2);
      bCtx.fill();

      const rg = rCtx.createRadialGradient(x, y, r * 0.1, x, y, r);
      rg.addColorStop(0, "rgba(55,55,55,0.25)");
      rg.addColorStop(1, "rgba(115,115,115,0)");
      rCtx.fillStyle = rg;
      rCtx.beginPath();
      rCtx.arc(x, y, r, 0, Math.PI * 2);
      rCtx.fill();
    }
  });
}

/**
 * Generates fine granular organic parenchymal tissue (organ, dermis, myelin) bump & roughness maps.
 */
export function createTissuePBRMaps(): PBRTextureSet {
  return buildCanvasPair("tissue", 256, (bCtx, rCtx, size) => {
    const rand = mulberry32(404);
    bCtx.fillStyle = "#909090";
    bCtx.fillRect(0, 0, size, size);
    rCtx.fillStyle = "#7a7a7a";
    rCtx.fillRect(0, 0, size, size);

    // Fine capillary / trabecular veining
    for (let i = 0; i < 38; i++) {
      bCtx.strokeStyle = `rgba(${60 + Math.floor(rand() * 45)},60,60,0.3)`;
      bCtx.lineWidth = 0.8 + rand() * 1.4;
      bCtx.beginPath();
      let x = rand() * size;
      let y = rand() * size;
      bCtx.moveTo(x, y);
      for (let s = 0; s < 6; s++) {
        x += (rand() - 0.5) * 45;
        y += (rand() - 0.5) * 45;
        bCtx.lineTo(x, y);
      }
      bCtx.stroke();
    }

    // Soft micro-nodular noise
    for (let i = 0; i < 800; i++) {
      const x = rand() * size;
      const y = rand() * size;
      const r = 1 + rand() * 4;
      const v = 100 + Math.floor(rand() * 115);
      bCtx.fillStyle = `rgba(${v},${v},${v},0.22)`;
      bCtx.beginPath();
      bCtx.arc(x, y, r, 0, Math.PI * 2);
      bCtx.fill();

      const rv = 95 + Math.floor(rand() * 90);
      rCtx.fillStyle = `rgba(${rv},${rv},${rv},0.25)`;
      rCtx.beginPath();
      rCtx.arc(x, y, r, 0, Math.PI * 2);
      rCtx.fill();
    }
  });
}

export function clearProceduralPBRCache(): void {
  for (const set of cache.values()) {
    set.bumpMap.dispose();
    set.roughnessMap.dispose();
  }
  cache.clear();
}

export function getProceduralPBRCacheSize(): number {
  return cache.size;
}
