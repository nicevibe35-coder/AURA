"use client";

import clsx from "clsx";
import { Layers, PanelLeftClose, PanelLeftOpen } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { isActive, navItems } from "./nav";

export function Sidebar({ collapsed, onToggle, onNavigate }: { collapsed: boolean; onToggle?: () => void; onNavigate?: () => void }) {
  const pathname = usePathname();

  return (
    <nav aria-label="Main" className="flex h-full flex-col">
      <div className={clsx("flex items-center gap-3 px-4 py-5", collapsed && "justify-center px-0")}>
        <div className="grid h-9 w-9 shrink-0 place-items-center rounded-[11px] bg-ink text-canvas shadow-sm">
          <Layers size={18} />
        </div>
        {!collapsed && (
          <div>
            <div className="text-[15px] font-semibold leading-none tracking-tight">AURA</div>
            <div className="mt-1 text-[11px] text-ink-3">Research workstation</div>
          </div>
        )}
      </div>

      <ul className="flex-1 space-y-0.5 overflow-y-auto px-2.5 pb-3">
        {navItems.map(({ label, href, icon: Icon }) => {
          const active = isActive(pathname, href);
          return (
            <li key={href}>
              <Link
                href={href}
                onClick={onNavigate}
                aria-current={active ? "page" : undefined}
                title={collapsed ? label : undefined}
                className={clsx(
                  "focus-ring group relative flex h-10 items-center gap-3 rounded-[10px] text-[13px] font-medium transition-all duration-200",
                  collapsed ? "justify-center" : "px-3",
                  active ? "bg-glass-strong text-ink shadow-sm" : "text-ink-2 hover:bg-glass hover:text-ink",
                )}
              >
                {active && <span className="absolute left-0 top-2 bottom-2 w-0.5 rounded-full bg-gain" />}
                <Icon size={17} className={clsx("shrink-0 transition-colors", active ? "text-ink" : "text-ink-3 group-hover:text-ink")} />
                {!collapsed && <span className="truncate">{label}</span>}
              </Link>
            </li>
          );
        })}
      </ul>

      {onToggle && (
        <div className="border-t border-line p-2.5">
          <button
            onClick={onToggle}
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            className={clsx("focus-ring flex h-9 w-full items-center gap-3 rounded-[10px] text-[13px] text-ink-3 transition-colors hover:bg-glass hover:text-ink", collapsed ? "justify-center" : "px-3")}
          >
            {collapsed ? <PanelLeftOpen size={17} /> : <PanelLeftClose size={17} />}
            {!collapsed && "Collapse"}
          </button>
        </div>
      )}
    </nav>
  );
}
