"use client";

import { useState, type ReactNode } from "react";
import { Button, PageHeader } from "@/components/ui/primitives";
import { ApiGate } from "./common";

function Switch({ mode, onChange }: { mode: "engine" | "sample"; onChange: (m: "engine" | "sample") => void }) {
  return (
    <div className="flex items-center gap-1" role="group" aria-label="Data mode">
      <Button variant={mode === "engine" ? "primary" : "secondary"} aria-pressed={mode === "engine"} onClick={() => onChange("engine")}>Real engine</Button>
      <Button variant={mode === "sample" ? "primary" : "secondary"} aria-pressed={mode === "sample"} onClick={() => onChange("sample")}>Sample preview</Button>
    </div>
  );
}

/** Real engine screens talk to the API. The sample preview keeps the original in-memory mock screens. */
export function EngineOrSample({ title, description, engine, sample }: { title: string; description: string; engine: ReactNode; sample: ReactNode }) {
  const [mode, setMode] = useState<"engine" | "sample">("engine");
  if (mode === "sample") return (<><div className="mb-3 flex justify-end"><Switch mode={mode} onChange={setMode} /></div>{sample}</>);
  return (
    <>
      <PageHeader title={title} description={description} actions={<Switch mode={mode} onChange={setMode} />} />
      <ApiGate>{() => engine}</ApiGate>
    </>
  );
}
