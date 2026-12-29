import { describe, expect, it } from "vitest";
import * as THREE from "three";
import { createInitialAtlasState } from "@/store/atlas-store";
import { LAYER_PRESET_COMBOS } from "@/data/layers";
import { getZAnatomyObjectName } from "@/lib/assets/zanatomy-alignment";
import {
  clearProceduralPBRCache,
  createBonePBRMaps,
  createMembranePBRMaps,
  createMusclePBRMaps,
  createTissuePBRMaps,
  getProceduralPBRCacheSize,
} from "@/lib/assets/procedural-pbr-textures";

describe("atlas peeling and hidden meshes state", () => {
  it("initializes peelShells false and hiddenMeshNames empty", () => {
    const state = createInitialAtlasState();
    expect(state.peelShells).toBe(false);
    expect(state.hiddenMeshNames).toEqual([]);
  });

  it("includes Bronchi & Organ Interiors preset enabling peel and explosion", () => {
    const preset = LAYER_PRESET_COMBOS.find((p) => p.id === "bronchi-interiors");
    expect(preset).toBeDefined();
    expect(preset?.peelShells).toBe(true);
    expect(preset?.explodeFactor).toBeGreaterThan(0.2);
    expect(preset?.dissectionMode).toBe("exploded");
  });
});

describe("procedural-pbr-textures", () => {
  it("returns valid bump and roughness maps safely in non-canvas environments", () => {
    clearProceduralPBRCache();
    expect(getProceduralPBRCacheSize()).toBe(0);

    const bone = createBonePBRMaps();
    const muscle = createMusclePBRMaps();
    const membrane = createMembranePBRMaps();
    const tissue = createTissuePBRMaps();

    expect(bone.bumpMap).toBeDefined();
    expect(bone.roughnessMap).toBeDefined();
    expect(muscle.bumpMap).toBeDefined();
    expect(membrane.bumpMap).toBeDefined();
    expect(tissue.bumpMap).toBeDefined();
  });
});

describe("getZAnatomyObjectName multi-primitive resolution", () => {
  it("prefers parent userData.za_name over child primitive mesh name", () => {
    const parent = new THREE.Group();
    parent.name = "Humerus.r";
    parent.userData = { za_name: "Humerus.r" };
    const child = new THREE.Mesh();
    child.name = "Humerus_1";
    parent.add(child);
    expect(getZAnatomyObjectName(child)).toBe("Humerus.r");
  });
});
