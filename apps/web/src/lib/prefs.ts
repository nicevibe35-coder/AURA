"use client";

import { useSyncExternalStore } from "react";

// Small persistent preference store (theme, density, reduced motion).
// Saved in the browser's localStorage and applied to the <html> element.

const listeners = new Set<() => void>();

export type PrefKey = "aura-theme" | "aura-density" | "aura-motion";

export function readPref(key: PrefKey, fallback: string): string {
  try {
    return localStorage.getItem(key) ?? fallback;
  } catch {
    return fallback; // storage blocked
  }
}

export function applyPref(key: PrefKey, value: string) {
  const root = document.documentElement;
  if (key === "aura-theme") {
    const dark = value === "dark" || (value === "system" && matchMedia("(prefers-color-scheme: dark)").matches);
    root.dataset.theme = dark ? "dark" : "light";
  } else if (key === "aura-density") {
    root.dataset.density = value;
  } else {
    root.dataset.motion = value;
  }
}

export function writePref(key: PrefKey, value: string) {
  applyPref(key, value);
  try {
    localStorage.setItem(key, value);
  } catch {
    /* storage blocked: the choice lasts for this visit only */
  }
  listeners.forEach((l) => l());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function usePref(key: PrefKey, fallback: string) {
  return useSyncExternalStore(
    subscribe,
    () => readPref(key, fallback),
    () => fallback,
  );
}
