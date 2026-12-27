import clsx from "clsx";
import Link from "next/link";
import type { ButtonHTMLAttributes, HTMLAttributes, ReactNode } from "react";

export function Card({ interactive = false, className, ...props }: HTMLAttributes<HTMLDivElement> & { interactive?: boolean }) {
  return <div className={clsx("glass min-w-0 p-5", interactive && "glass-interactive", className)} {...props} />;
}

export type Tone = "gain" | "loss" | "info" | "warn" | "neutral";

const toneClass: Record<Tone, string> = {
  gain: "bg-gain-soft text-gain",
  loss: "bg-loss-soft text-loss",
  info: "bg-info-soft text-info",
  warn: "bg-warn-soft text-warn",
  neutral: "bg-glass-strong text-ink-2",
};

const toneText: Record<Tone, string> = {
  gain: "text-gain",
  loss: "text-loss",
  info: "text-info",
  warn: "text-warn",
  neutral: "text-ink-2",
};

export function Badge({ tone = "neutral", children, className }: { tone?: Tone; children: ReactNode; className?: string }) {
  return (
    <span className={clsx("inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border border-line px-2.5 py-0.5 text-[11px] font-medium tracking-wide", toneClass[tone], className)}>
      {children}
    </span>
  );
}

/** Every mock figure in the app sits next to this tag. */
export function SampleTag() {
  return <Badge tone="warn">SAMPLE</Badge>;
}

const statusTones: Record<string, Tone> = {
  Open: "gain", Connected: "gain", Active: "gain", Filled: "gain", Win: "gain", "Within limit": "gain", Complete: "gain",
  Syncing: "info", Pending: "warn", Draft: "warn", "Near limit": "warn", Medium: "warn", Running: "info",
  Error: "loss", Breached: "loss", Loss: "loss", Failed: "loss", High: "loss", Cancelled: "neutral",
  Closed: "neutral", "Not connected": "neutral", Low: "neutral", Breakeven: "neutral",
};

export function StatusBadge({ status }: { status: string }) {
  return <Badge tone={statusTones[status] ?? "neutral"}>{status}</Badge>;
}

type ButtonVariant = "primary" | "secondary" | "ghost" | "danger";

const buttonClass: Record<ButtonVariant, string> = {
  primary: "bg-ink text-canvas hover:opacity-90 border border-transparent shadow-sm",
  secondary: "glass text-ink hover:border-line-strong",
  ghost: "text-ink-2 hover:text-ink hover:bg-glass border border-transparent",
  danger: "bg-loss-soft text-loss border border-line hover:border-loss",
};

export function buttonStyles(variant: ButtonVariant = "secondary", className?: string) {
  return clsx(
    "focus-ring inline-flex h-9 items-center justify-center gap-2 whitespace-nowrap rounded-[10px] px-4 text-[13px] font-medium",
    "transition-all duration-200 ease-[var(--ease-aura)] active:scale-[0.97] disabled:pointer-events-none disabled:opacity-50",
    buttonClass[variant],
    className,
  );
}

export function Button({ variant = "secondary", className, ...props }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: ButtonVariant }) {
  return <button className={buttonStyles(variant, className)} {...props} />;
}

export function LinkButton({ href, variant = "secondary", className, children }: { href: string; variant?: ButtonVariant; className?: string; children: ReactNode }) {
  return (
    <Link href={href} className={buttonStyles(variant, className)}>
      {children}
    </Link>
  );
}

/** Signed value with an arrow, so gain and loss never rely on colour alone. */
export function Delta({ value, text }: { value: number; text: string }) {
  const tone = value > 0 ? "gain" : value < 0 ? "loss" : "neutral";
  const arrow = value > 0 ? "▲" : value < 0 ? "▼" : "–";
  return (
    <span className={clsx("num inline-flex items-center gap-1", toneText[tone])}>
      <span aria-hidden className="text-[9px]">{arrow}</span>
      {text}
    </span>
  );
}

export function MetricCard({ label, value, hint, href, index = 0, tone = "neutral", real = false }: { label: string; value: ReactNode; hint?: ReactNode; href?: string; index?: number; tone?: Tone; real?: boolean }) {
  const body = (
    <Card interactive={Boolean(href)} className="rise h-full" style={{ animationDelay: `${index * 50}ms` }}>
      <span className="block text-xs font-medium text-ink-3">{label}</span>
      <div className={clsx("num mt-3 text-[24px] font-semibold leading-none", tone === "neutral" ? "text-ink" : toneText[tone])}>{value}</div>
      <div className="mt-3 flex items-center justify-between gap-2">
        <span className="min-w-0 text-xs text-ink-3">{hint}</span>
        {!real && <span className="shrink-0"><SampleTag /></span>}
      </div>
    </Card>
  );
  return href ? (
    <Link href={href} className="focus-ring block rounded-[16px]">
      {body}
    </Link>
  ) : (
    body
  );
}

export function PageHeader({ title, description, actions }: { title: string; description: string; actions?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 className="text-[22px] font-semibold tracking-tight">{title}</h1>
        <p className="mt-1 max-w-2xl text-[13px] text-ink-2">{description}</p>
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

export function SectionTitle({ title, right }: { title: string; right?: ReactNode }) {
  return (
    <div className="mb-4 flex items-center justify-between gap-3">
      <h2 className="text-sm font-semibold">{title}</h2>
      <div className="flex items-center gap-2">{right}</div>
    </div>
  );
}

export function Notice({ tone = "info", className, children }: { tone?: Tone; className?: string; children: ReactNode }) {
  return <div className={clsx("rounded-[12px] border border-line px-4 py-3 text-[13px]", toneClass[tone], className)}>{children}</div>;
}
