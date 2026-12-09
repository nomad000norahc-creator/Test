"use client";
/**
 * Tiny global store (no extra dependency) built on useSyncExternalStore.
 * Holds the cross-section "machine state": loader, language, sound, print progress.
 */
import { useSyncExternalStore } from "react";
import type { Lang } from "@/content/site";

export interface MachineState {
  /** Bed-leveling loader finished (or skipped). */
  booted: boolean;
  lang: Lang;
  sound: boolean;
  /** At least one WebGL frame rendered — hero swaps its static SVG for the live print. */
  webglReady: boolean;
  /** Hero logo print finished. */
  heroPrinted: boolean;
  /** Page scrolled to the end. */
  complete: boolean;
  reducedMotion: boolean;
  coarsePointer: boolean;
  /** Accent colour of the materials section (shifts with the chosen filament). */
  materialAccent: string;
  /** Filament name shown in the HUD. */
  hudMaterial: string;
  /** A full-screen case study is open: the shared canvas is raised above it. */
  modal: boolean;
}

let state: MachineState = {
  booted: false,
  lang: "en",
  sound: false,
  webglReady: false,
  heroPrinted: false,
  complete: false,
  reducedMotion: false,
  coarsePointer: false,
  materialAccent: "#FF5A1F",
  hudMaterial: "PLA",
  modal: false,
};

const listeners = new Set<() => void>();

export const machine = {
  get: () => state,
  set(patch: Partial<MachineState>) {
    let changed = false;
    for (const k in patch) {
      const key = k as keyof MachineState;
      if (state[key] !== patch[key]) changed = true;
    }
    if (!changed) return;
    state = { ...state, ...patch };
    listeners.forEach((l) => l());
  },
  subscribe(l: () => void) {
    listeners.add(l);
    return () => listeners.delete(l);
  },
};

const serverState = state;

/** Select a slice of the machine state. */
export function useMachine<T>(selector: (s: MachineState) => T): T {
  return useSyncExternalStore(
    machine.subscribe,
    () => selector(machine.get()),
    () => selector(serverState),
  );
}

/**
 * Live scroll telemetry, written by the Lenis provider every frame.
 * Deliberately NOT reactive — read it inside rAF/useFrame loops to avoid re-renders.
 */
export const scrollState = {
  progress: 0, // 0..1 over the whole document
  velocity: 0,
  y: 0,
};
