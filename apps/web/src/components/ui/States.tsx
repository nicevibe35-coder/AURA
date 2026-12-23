import clsx from "clsx";
import { AlertTriangle, Inbox } from "lucide-react";
import type { ReactNode } from "react";
import { Card } from "./primitives";

export function EmptyState({ title, hint, action }: { title: string; hint?: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center gap-3 px-6 py-12 text-center">
      <div className="grid h-11 w-11 place-items-center rounded-full border border-line bg-glass-strong text-ink-3">
        <Inbox size={18} />
      </div>
      <div>
        <p className="text-sm font-medium">{title}</p>
        {hint && <p className="mt-1 max-w-sm text-[13px] text-ink-3">{hint}</p>}
      </div>
      {action}
    </div>
  );
}

export function ErrorPanel({ title, message, action }: { title: string; message: string; action?: ReactNode }) {
  return (
    <div role="alert" className="flex items-start gap-3 rounded-[14px] border border-loss/40 bg-loss-soft px-4 py-4">
      <AlertTriangle size={18} className="mt-0.5 shrink-0 text-loss" />
      <div className="flex-1">
        <p className="text-sm font-medium text-loss">{title}</p>
        <p className="mt-1 text-[13px] text-ink-2">{message}</p>
        {action && <div className="mt-3">{action}</div>}
      </div>
    </div>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return <div className={clsx("skeleton rounded-[10px]", className)} />;
}

/** Placeholder shaped like a typical page: a row of metric cards and two panels. */
export function PageSkeleton({ cards = 4 }: { cards?: number }) {
  return (
    <div aria-busy="true" aria-label="Loading" className="space-y-4">
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {Array.from({ length: cards }).map((_, i) => (
          <Card key={i}>
            <Skeleton className="h-3 w-24" />
            <Skeleton className="mt-4 h-7 w-32" />
            <Skeleton className="mt-4 h-3 w-20" />
          </Card>
        ))}
      </div>
      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <Skeleton className="h-4 w-40" />
          <Skeleton className="mt-4 h-56 w-full" />
        </Card>
        <Card>
          <Skeleton className="h-4 w-28" />
          <Skeleton className="mt-4 h-56 w-full" />
        </Card>
      </div>
    </div>
  );
}
