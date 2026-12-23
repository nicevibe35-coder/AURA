// Number and date formatting. Fixed "en-US" so server and browser render identical text.

const formatters = new Map<number, Intl.NumberFormat>();
function nf(decimals: number) {
  let f = formatters.get(decimals);
  if (!f) {
    f = new Intl.NumberFormat("en-US", { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
    formatters.set(decimals, f);
  }
  return f;
}

export const num = (n: number, decimals = 2) => nf(decimals).format(n);
export const money = (n: number, decimals = 2) => `${n < 0 ? "-" : ""}$${nf(decimals).format(Math.abs(n))}`;
export const signedMoney = (n: number, decimals = 2) =>
  `${n > 0 ? "+" : n < 0 ? "-" : ""}$${nf(decimals).format(Math.abs(n))}`;
export const pct = (n: number, decimals = 1) => `${nf(decimals).format(n)}%`;
export const signedPct = (n: number, decimals = 2) =>
  `${n > 0 ? "+" : n < 0 ? "-" : ""}${nf(decimals).format(Math.abs(n))}%`;
export const signedNum = (n: number, decimals = 2) =>
  `${n > 0 ? "+" : n < 0 ? "-" : ""}${nf(decimals).format(Math.abs(n))}`;

/** "2026-03-04T09:15:00.000Z" -> "2026-03-04 09:15" */
export const dateTime = (iso: string) => iso.slice(0, 16).replace("T", " ");
export const dateOnly = (iso: string) => iso.slice(0, 10);

export function monthKey(iso: string) {
  return iso.slice(0, 7); // "2026-03"
}

export function holdLabel(minutes: number) {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return h > 0 ? `${h}h ${m}m` : `${m}m`;
}
