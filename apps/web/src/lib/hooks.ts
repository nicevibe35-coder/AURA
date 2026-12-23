"use client";

import { useEffect, useState } from "react";

/**
 * Mock data is available instantly, so this adds a short delay to let you see the
 * loading skeletons. It is removed in Stage 8 when real API requests provide loading states.
 */
export function useMockLoading(ms = 450) {
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    const id = setTimeout(() => setLoading(false), ms);
    return () => clearTimeout(id);
  }, [ms]);
  return loading;
}

/** Calls onOutside when the user clicks outside the element or presses Escape. */
export function useDismiss(ref: React.RefObject<HTMLElement | null>, open: boolean, onOutside: () => void) {
  useEffect(() => {
    if (!open) return;
    function onClick(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) onOutside();
    }
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") onOutside();
    }
    document.addEventListener("mousedown", onClick);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onClick);
      document.removeEventListener("keydown", onKey);
    };
  }, [ref, open, onOutside]);
}
