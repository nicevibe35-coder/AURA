"use client";

import clsx from "clsx";
import { useId, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from "react";

const control =
  "focus-ring w-full rounded-[10px] border border-line bg-glass px-3 text-[13px] text-ink placeholder:text-ink-3 " +
  "transition-colors duration-150 hover:border-line-strong focus:border-info disabled:opacity-50";

export function Field({ label, error, hint, htmlFor, children, className }: { label: string; error?: string; hint?: string; htmlFor?: string; children: ReactNode; className?: string }) {
  return (
    <div className={clsx("space-y-1.5", className)}>
      <label htmlFor={htmlFor} className="text-xs font-medium text-ink-2">{label}</label>
      {children}
      {error ? <p role="alert" className="text-xs text-loss">{error}</p> : hint ? <p className="text-xs text-ink-3">{hint}</p> : null}
    </div>
  );
}

type InputProps = InputHTMLAttributes<HTMLInputElement> & { label: string; error?: string; hint?: string };

export function Input({ label, error, hint, className, id, ...props }: InputProps) {
  const auto = useId();
  const inputId = id ?? auto;
  return (
    <Field label={label} error={error} hint={hint} htmlFor={inputId} className={className}>
      <input id={inputId} aria-invalid={Boolean(error)} className={clsx(control, "h-9", error && "border-loss")} {...props} />
    </Field>
  );
}

type SelectProps = SelectHTMLAttributes<HTMLSelectElement> & { label: string; error?: string; options: { value: string; label: string }[] };

export function Select({ label, error, options, className, id, ...props }: SelectProps) {
  const auto = useId();
  const selectId = id ?? auto;
  return (
    <Field label={label} error={error} htmlFor={selectId} className={className}>
      <select id={selectId} aria-invalid={Boolean(error)} className={clsx(control, "h-9 cursor-pointer appearance-none bg-no-repeat pr-8", error && "border-loss")} {...props}>
        {options.map((o) => (
          <option key={o.value} value={o.value}>{o.label}</option>
        ))}
      </select>
    </Field>
  );
}

export function Textarea({ label, hint, className, id, ...props }: TextareaHTMLAttributes<HTMLTextAreaElement> & { label: string; hint?: string }) {
  const auto = useId();
  const areaId = id ?? auto;
  return (
    <Field label={label} hint={hint} htmlFor={areaId} className={className}>
      <textarea id={areaId} className={clsx(control, "min-h-24 py-2")} {...props} />
    </Field>
  );
}

/** Bare search/filter input without a visible label (the label is for screen readers). */
export function SearchInput({ label, className, ...props }: InputHTMLAttributes<HTMLInputElement> & { label: string }) {
  return <input type="search" aria-label={label} className={clsx(control, "h-9", className)} {...props} />;
}

export function FilterSelect({ label, value, onChange, options, className }: { label: string; value: string; onChange: (v: string) => void; options: { value: string; label: string }[]; className?: string }) {
  return (
    <select aria-label={label} value={value} onChange={(e) => onChange(e.target.value)} className={clsx(control, "h-9 w-auto cursor-pointer pr-8", className)}>
      {options.map((o) => (
        <option key={o.value} value={o.value}>{o.label}</option>
      ))}
    </select>
  );
}

export function Toggle({ label, checked, onChange, description }: { label: string; checked: boolean; onChange: (v: boolean) => void; description?: string }) {
  return (
    <label className="flex cursor-pointer items-start justify-between gap-4 py-1.5">
      <span>
        <span className="block text-[13px] font-medium">{label}</span>
        {description && <span className="block text-xs text-ink-3">{description}</span>}
      </span>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        onClick={() => onChange(!checked)}
        className={clsx("focus-ring relative mt-0.5 h-5 w-9 shrink-0 rounded-full border border-line transition-colors duration-200", checked ? "bg-gain" : "bg-glass-strong")}
      >
        <span className={clsx("absolute top-0.5 h-3.5 w-3.5 rounded-full bg-white shadow transition-all duration-200", checked ? "left-[18px]" : "left-0.5")} />
      </button>
    </label>
  );
}

export function Segmented<T extends string>({ label, value, onChange, options }: { label: string; value: T; onChange: (v: T) => void; options: { value: T; label: string }[] }) {
  return (
    <div role="radiogroup" aria-label={label} className="glass inline-flex items-center gap-0.5 rounded-[10px] p-0.5">
      {options.map((o) => (
        <button
          key={o.value}
          role="radio"
          aria-checked={value === o.value}
          onClick={() => onChange(o.value)}
          className={clsx("focus-ring h-7 rounded-[8px] px-3 text-xs font-medium transition-all duration-200", value === o.value ? "bg-ink text-canvas" : "text-ink-2 hover:text-ink")}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Tabs<T extends string>({ tabs, value, onChange }: { tabs: { id: T; label: string }[]; value: T; onChange: (v: T) => void }) {
  function onKeyDown(e: React.KeyboardEvent) {
    const index = tabs.findIndex((t) => t.id === value);
    if (e.key === "ArrowRight") onChange(tabs[(index + 1) % tabs.length].id);
    if (e.key === "ArrowLeft") onChange(tabs[(index - 1 + tabs.length) % tabs.length].id);
  }
  return (
    <div role="tablist" onKeyDown={onKeyDown} className="mb-5 flex gap-1 border-b border-line">
      {tabs.map((t) => (
        <button
          key={t.id}
          role="tab"
          aria-selected={value === t.id}
          tabIndex={value === t.id ? 0 : -1}
          onClick={() => onChange(t.id)}
          className={clsx(
            "focus-ring relative -mb-px px-4 py-2.5 text-[13px] font-medium transition-colors duration-200",
            value === t.id ? "text-ink after:absolute after:inset-x-3 after:bottom-0 after:h-0.5 after:rounded-full after:bg-ink" : "text-ink-3 hover:text-ink",
          )}
        >
          {t.label}
        </button>
      ))}
    </div>
  );
}

/** Pick several values by toggling pill buttons. */
export function ChipSelect({ label, options, value, onChange, error }: { label: string; options: string[]; value: string[]; onChange: (v: string[]) => void; error?: string }) {
  return (
    <Field label={label} error={error}>
      <div className="flex flex-wrap gap-1.5">
        {options.map((o) => {
          const on = value.includes(o);
          return (
            <button
              key={o}
              type="button"
              aria-pressed={on}
              onClick={() => onChange(on ? value.filter((v) => v !== o) : [...value, o])}
              className={clsx("focus-ring num rounded-full border px-3 py-1 text-xs transition-all duration-200", on ? "border-transparent bg-ink text-canvas" : "border-line text-ink-2 hover:border-line-strong hover:text-ink")}
            >
              {o}
            </button>
          );
        })}
      </div>
    </Field>
  );
}
