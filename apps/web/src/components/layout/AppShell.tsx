"use client";

import clsx from "clsx";
import { useState, type ReactNode } from "react";
import { Dialog } from "@/components/ui/Dialog";
import { ToastProvider } from "@/components/ui/Toast";
import { AuthGate } from "@/lib/auth";
import { StoreProvider } from "@/lib/store";
import { Sidebar } from "./Sidebar";
import { Topbar } from "./Topbar";

export function AppShell({ children }: { children: ReactNode }) {
  const [collapsed, setCollapsed] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);

  return (
    <AuthGate>
    <StoreProvider>
      <ToastProvider>
        {/* Desktop sidebar */}
        <aside className={clsx("glass fixed inset-y-3 left-3 z-20 hidden rounded-[20px] transition-[width] duration-300 ease-[var(--ease-aura)] lg:block", collapsed ? "w-[72px]" : "w-[236px]")}>
          <Sidebar collapsed={collapsed} onToggle={() => setCollapsed((c) => !c)} />
        </aside>

        {/* Mobile and tablet drawer */}
        <Dialog open={drawerOpen} onClose={() => setDrawerOpen(false)} title="Navigation" placement="right">
          <Sidebar collapsed={false} onNavigate={() => setDrawerOpen(false)} />
        </Dialog>

        <div className={clsx("transition-[padding] duration-300 ease-[var(--ease-aura)]", collapsed ? "lg:pl-[96px]" : "lg:pl-[260px]")}>
          <Topbar onOpenMenu={() => setDrawerOpen(true)} />
          <main className="mx-auto max-w-[1400px] px-4 py-6 md:px-6">{children}</main>
        </div>
      </ToastProvider>
    </StoreProvider>
    </AuthGate>
  );
}
