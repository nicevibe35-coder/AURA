"use client";

import { Dialog } from "@/components/ui/Dialog";
import { Delta, StatusBadge } from "@/components/ui/primitives";
import { dateTime, holdLabel, money, num } from "@/lib/format";
import type { Trade } from "@/lib/mock";
import { useStore } from "@/lib/store";

export function TradeDrawer({ trade, onClose }: { trade: Trade | null; onClose: () => void }) {
  const { strategies, backtests } = useStore();
  if (!trade) return <Dialog open={false} onClose={onClose} title="Trade" placement="right">{null}</Dialog>;
  const strategy = strategies.find((s) => s.id === trade.strategyId)?.name ?? "Deleted strategy";
  const run = backtests.find((b) => b.id === trade.backtestId)?.name ?? "Unknown run";

  const rows: [string, React.ReactNode][] = [
    ["Result", <StatusBadge key="r" status={trade.result} />],
    ["Market", trade.market],
    ["Direction", trade.direction],
    ["Opened", <span key="o" className="num">{dateTime(trade.openedAt)} UTC</span>],
    ["Closed", <span key="c" className="num">{dateTime(trade.closedAt)} UTC</span>],
    ["Held for", <span key="h" className="num">{holdLabel(trade.holdMin)}</span>],
    ["Session", trade.session],
    ["Planned R:R", <span key="p" className="num">1 : {num(trade.plannedRR, 1)}</span>],
    ["Realised R", <Delta key="rr" value={trade.rMultiple} text={`${num(Math.abs(trade.rMultiple))}R`} />],
    ["P&L", <Delta key="pl" value={trade.pnl} text={money(Math.abs(trade.pnl))} />],
    ["Strategy", strategy],
    ["Backtest run", run],
  ];

  return (
    <Dialog open onClose={onClose} title={`${trade.market} ${trade.direction}`} description={`Trade ${trade.id} · sample data`} placement="right">
      <dl className="divide-y divide-line">
        {rows.map(([label, value]) => (
          <div key={label} className="flex items-center justify-between gap-4 py-2.5 text-[13px]">
            <dt className="text-ink-3">{label}</dt>
            <dd className="text-right font-medium">{value}</dd>
          </div>
        ))}
      </dl>
    </Dialog>
  );
}
