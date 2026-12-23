"use client";

import { Bell, Menu, Settings, User } from "lucide-react";
import Link from "next/link";
import { useRef, useState, type ReactNode } from "react";
import { Badge } from "@/components/ui/primitives";
import { ThemeToggle } from "@/components/ui/ThemeToggle";
import { signOut, useSession } from "@/lib/auth";
import { useDismiss } from "@/lib/hooks";
import { authConfigured } from "@/lib/supabase";
import { notifications } from "@/lib/mock";
import { useStore } from "@/lib/store";
import { GlobalSearch } from "./GlobalSearch";

function Menu_({ trigger, children, label }: { trigger: ReactNode; children: (close: () => void) => ReactNode; label: string }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useDismiss(ref, open, () => setOpen(false));
  return (
    <div ref={ref} className="relative">
      <button onClick={() => setOpen((o) => !o)} aria-label={label} aria-expanded={open} className="focus-ring glass relative grid h-9 w-9 place-items-center rounded-full text-ink-2 transition-colors hover:text-ink">
        {trigger}
      </button>
      {open && <div className="glass-solid slide-up absolute right-0 top-11 z-40 w-72 rounded-[14px] p-1.5">{children(() => setOpen(false))}</div>}
    </div>
  );
}

export function Topbar({ onOpenMenu }: { onOpenMenu: () => void }) {
  const { profile } = useStore();
  const { session } = useSession();
  return (
    <header className="sticky top-0 z-30 flex h-16 items-center gap-3 border-b border-line bg-canvas/60 px-4 backdrop-blur-xl md:px-6">
      <button onClick={onOpenMenu} aria-label="Open navigation" className="focus-ring glass grid h-9 w-9 place-items-center rounded-full text-ink-2 lg:hidden">
        <Menu size={17} />
      </button>
      <GlobalSearch />
      <div className="ml-auto flex items-center gap-2.5">
        <Badge tone="warn" className="hidden sm:inline-flex">SAMPLE DATA</Badge>
        <div className="hidden md:block"><ThemeToggle size="sm" /></div>

        <Menu_ label="Notifications" trigger={<><Bell size={16} /><span className="absolute right-2 top-2 h-1.5 w-1.5 rounded-full bg-loss" /></>}>
          {() => (
            <div>
              <p className="px-3 py-2 text-xs font-medium text-ink-3">Notifications (sample)</p>
              {notifications.map((n) => (
                <div key={n.id} className="rounded-[10px] px-3 py-2 text-[13px] hover:bg-glass-strong">
                  <p>{n.text}</p>
                  <p className="mt-0.5 text-xs text-ink-3">{n.time}</p>
                </div>
              ))}
            </div>
          )}
        </Menu_>

        <Menu_ label="Profile menu" trigger={<User size={16} />}>
          {(close) => (
            <div>
              <div className="px-3 py-2">
                <p className="text-[13px] font-medium">{profile.displayName}</p>
                <p className="text-xs text-ink-3">{session?.user.email ?? profile.email}</p>
              </div>
              <div className="my-1 border-t border-line md:hidden"><div className="py-2"><ThemeToggle size="sm" /></div></div>
              <Link href="/settings" onClick={close} className="focus-ring flex items-center gap-2 rounded-[10px] px-3 py-2 text-[13px] transition-colors hover:bg-glass-strong">
                <Settings size={14} /> Settings and profile
              </Link>
              {authConfigured && <button onClick={() => { close(); void signOut(); }} className="focus-ring flex w-full items-center gap-2 rounded-[10px] px-3 py-2 text-left text-[13px] transition-colors hover:bg-glass-strong">Sign out</button>}
            </div>
          )}
        </Menu_>
      </div>
    </header>
  );
}
