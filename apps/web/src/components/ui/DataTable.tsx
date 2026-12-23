"use client";

import clsx from "clsx";
import { ArrowDown, ArrowUp, ArrowUpDown, ChevronLeft, ChevronRight } from "lucide-react";
import { useMemo, useState, type ReactNode } from "react";
import { EmptyState } from "./States";

export type Column<T> = {
  key: string;
  header: string;
  cell: (row: T) => ReactNode;
  /** Provide this to make the column sortable. */
  sortValue?: (row: T) => string | number;
  align?: "left" | "right";
  className?: string;
};

type Props<T> = {
  columns: Column<T>[];
  rows: T[];
  rowKey: (row: T) => string;
  onRowClick?: (row: T) => void;
  pageSize?: number;
  initialSort?: { key: string; dir: "asc" | "desc" };
  emptyTitle?: string;
  emptyHint?: string;
  emptyAction?: ReactNode;
  compact?: boolean;
};

export function DataTable<T>({ columns, rows, rowKey, onRowClick, pageSize = 12, initialSort, emptyTitle = "Nothing to show", emptyHint, emptyAction, compact }: Props<T>) {
  const [sort, setSort] = useState(initialSort ?? null);
  const [page, setPage] = useState(0);

  const sorted = useMemo(() => {
    if (!sort) return rows;
    const col = columns.find((c) => c.key === sort.key);
    if (!col?.sortValue) return rows;
    const get = col.sortValue;
    return [...rows].sort((a, b) => {
      const x = get(a);
      const y = get(b);
      const cmp = typeof x === "number" && typeof y === "number" ? x - y : String(x).localeCompare(String(y));
      return sort.dir === "asc" ? cmp : -cmp;
    });
  }, [rows, columns, sort]);

  const pages = Math.max(1, Math.ceil(sorted.length / pageSize));
  const current = Math.min(page, pages - 1);
  const visible = sorted.slice(current * pageSize, current * pageSize + pageSize);

  function toggleSort(key: string) {
    setPage(0);
    setSort((s) => (s?.key === key ? { key, dir: s.dir === "asc" ? "desc" : "asc" } : { key, dir: "desc" }));
  }

  if (rows.length === 0) return <EmptyState title={emptyTitle} hint={emptyHint} action={emptyAction} />;

  return (
    <div>
      <div className="-mx-5 overflow-x-auto px-5">
        <table className="w-full min-w-max border-separate border-spacing-0 text-[13px]">
          <thead>
            <tr>
              {columns.map((c) => {
                const active = sort?.key === c.key;
                const Icon = !active ? ArrowUpDown : sort?.dir === "asc" ? ArrowUp : ArrowDown;
                return (
                  <th
                    key={c.key}
                    scope="col"
                    aria-sort={active ? (sort?.dir === "asc" ? "ascending" : "descending") : c.sortValue ? "none" : undefined}
                    className={clsx("sticky top-0 border-b border-line bg-transparent px-3 py-2.5 text-xs font-medium text-ink-3", c.align === "right" ? "text-right" : "text-left")}
                  >
                    {c.sortValue ? (
                      <button onClick={() => toggleSort(c.key)} className={clsx("focus-ring inline-flex items-center gap-1 rounded transition-colors hover:text-ink", active && "text-ink", c.align === "right" && "flex-row-reverse")}>
                        {c.header}
                        <Icon size={12} className={active ? "opacity-100" : "opacity-40"} />
                      </button>
                    ) : (
                      c.header
                    )}
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {visible.map((row) => (
              <tr
                key={rowKey(row)}
                onClick={onRowClick ? () => onRowClick(row) : undefined}
                onKeyDown={onRowClick ? (e) => e.key === "Enter" && onRowClick(row) : undefined}
                tabIndex={onRowClick ? 0 : undefined}
                className={clsx("group transition-colors duration-150 hover:bg-glass-strong", onRowClick && "focus-ring cursor-pointer")}
              >
                {columns.map((c) => (
                  <td key={c.key} className={clsx("border-b border-line px-3", compact ? "py-2" : "py-3", c.align === "right" && "text-right", c.className)}>
                    {c.cell(row)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {pages > 1 && (
        <div className="mt-3 flex items-center justify-between text-xs text-ink-3">
          <span className="num">
            {current * pageSize + 1}–{Math.min(sorted.length, (current + 1) * pageSize)} of {sorted.length}
          </span>
          <div className="flex items-center gap-1">
            <button aria-label="Previous page" disabled={current === 0} onClick={() => setPage(current - 1)} className="focus-ring grid h-7 w-7 place-items-center rounded-full transition-colors hover:bg-glass-strong disabled:opacity-30">
              <ChevronLeft size={15} />
            </button>
            <span className="num px-2">{current + 1} / {pages}</span>
            <button aria-label="Next page" disabled={current >= pages - 1} onClick={() => setPage(current + 1)} className="focus-ring grid h-7 w-7 place-items-center rounded-full transition-colors hover:bg-glass-strong disabled:opacity-30">
              <ChevronRight size={15} />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
