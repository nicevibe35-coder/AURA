import { BarChart3, CalendarDays, Database, FlaskConical, Globe, History, LayoutDashboard, ListOrdered, Settings, ShieldAlert, SlidersHorizontal, Star, Wallet, type LucideIcon } from "lucide-react";

export type NavItem = { label: string; href: string; icon: LucideIcon };

// Order matches the product brief.
export const navItems: NavItem[] = [
  { label: "Overview", href: "/", icon: LayoutDashboard },
  { label: "Markets", href: "/markets", icon: Globe },
  { label: "Strategy Lab", href: "/strategies", icon: FlaskConical },
  { label: "Backtesting", href: "/backtesting", icon: History },
  { label: "Optimisation", href: "/optimisation", icon: SlidersHorizontal },
  { label: "Paper Trading", href: "/paper", icon: Wallet },
  { label: "Trade History", href: "/trades", icon: ListOrdered },
  { label: "Analytics", href: "/analytics", icon: BarChart3 },
  { label: "Risk Management", href: "/risk", icon: ShieldAlert },
  { label: "Watchlist", href: "/watchlist", icon: Star },
  { label: "Economic Calendar", href: "/calendar", icon: CalendarDays },
  { label: "Data Sources", href: "/data-sources", icon: Database },
  { label: "Settings", href: "/settings", icon: Settings },
];

export function isActive(pathname: string, href: string) {
  return href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(`${href}/`);
}
