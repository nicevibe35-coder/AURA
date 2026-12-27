import { BarChart3, Bot, FlaskConical, Globe, History, LayoutDashboard, ListOrdered, PlugZap, Settings, ShieldAlert, Wallet, type LucideIcon } from "lucide-react";

export type NavItem = { label: string; href: string; icon: LucideIcon };

// Order matches the product brief.
export const navItems: NavItem[] = [
  { label: "Overview", href: "/", icon: LayoutDashboard },
  { label: "AI Command Center", href: "/assistant", icon: Bot },
  { label: "Market Explorer", href: "/markets", icon: Globe },
  { label: "Charts", href: "/charts", icon: BarChart3 },
  { label: "Strategy Lab", href: "/strategies", icon: FlaskConical },
  { label: "Backtesting", href: "/backtesting", icon: History },
  { label: "Paper Trading", href: "/paper", icon: Wallet },
  { label: "Analytics", href: "/analytics", icon: BarChart3 },
  { label: "Risk Center", href: "/risk", icon: ShieldAlert },
  { label: "History", href: "/history", icon: ListOrdered },
  { label: "MT5 Connection", href: "/mt5", icon: PlugZap },
  { label: "Settings", href: "/settings", icon: Settings },
];

export function isActive(pathname: string, href: string) {
  return href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(`${href}/`);
}
