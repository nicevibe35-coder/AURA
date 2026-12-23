"use client";

import { Monitor, Moon, Sun } from "lucide-react";
import clsx from "clsx";
import { usePref, writePref } from "@/lib/prefs";

export type ThemeChoice = "light" | "dark" | "system";

const options = [
  { value: "light", label: "Light", icon: Sun },
  { value: "dark", label: "Dark", icon: Moon },
  { value: "system", label: "System", icon: Monitor },
] as const;

export function ThemeToggle({ size = "md" }: { size?: "sm" | "md" }) {
  const choice = usePref("aura-theme", "light");
  const box = size === "sm" ? "h-7 w-7" : "h-8 w-8";

  return (
    <div role="radiogroup" aria-label="Theme" className="glass inline-flex items-center gap-0.5 rounded-full p-1">
      {options.map(({ value, label, icon: Icon }) => (
        <button
          key={value}
          role="radio"
          aria-checked={choice === value}
          aria-label={`${label} theme`}
          title={`${label} theme`}
          onClick={() => writePref("aura-theme", value)}
          className={clsx(
            "focus-ring grid place-items-center rounded-full transition-all duration-200",
            box,
            choice === value ? "bg-ink text-canvas" : "text-ink-3 hover:text-ink",
          )}
        >
          <Icon size={14} />
        </button>
      ))}
    </div>
  );
}
