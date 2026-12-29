"use client";

import React from "react";
import { WebGLCanvasWrapper } from "@/components/three/WebGLCanvasWrapper";
import { LightingRig } from "@/components/three/LightingRig";
import { CameraController } from "@/components/three/CameraController";
import {
  RealisticBloodCirculationScene,
  RealisticBreathingScene,
  RealisticCardiacCycleScene,
  RealisticKidneyFiltrationScene,
  RealisticMuscleContractionScene,
  RealisticNeuralImpulseScene,
} from "@/components/three/simulations/RealisticPhysiologyScenes";
import type { PhysiologySimulation } from "@/types/simulation";

export function PhysiologySimCanvas({
  sceneKey,
  progress,
}: {
  sceneKey: PhysiologySimulation["sceneKey"];
  progress: number;
}) {
  return (
    <WebGLCanvasWrapper
      cameraPosition={[0, 0.14, 1.05]}
      fov={42}
      localClippingEnabled={true}
      ariaLabel={`3D physiology simulation: ${sceneKey}`}
    >
      <LightingRig showFloor={false} />
      <CameraController
        desiredPosition={[0, 0.14, 1.05]}
        desiredTarget={[0, 0, 0]}
        revision={sceneKey.length}
        minDistance={0.32}
        maxDistance={2.8}
      />
      {sceneKey === "cardiac_cycle" && <RealisticCardiacCycleScene progress={progress} />}
      {sceneKey === "breathing_mechanics" && <RealisticBreathingScene progress={progress} />}
      {sceneKey === "muscle_contraction" && <RealisticMuscleContractionScene progress={progress} />}
      {sceneKey === "neural_impulse" && <RealisticNeuralImpulseScene progress={progress} />}
      {sceneKey === "blood_circulation" && <RealisticBloodCirculationScene progress={progress} />}
      {sceneKey === "kidney_filtration" && <RealisticKidneyFiltrationScene progress={progress} />}
    </WebGLCanvasWrapper>
  );
}
