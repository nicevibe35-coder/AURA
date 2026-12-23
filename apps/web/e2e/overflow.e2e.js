const { chromium } = require("playwright");
const routes = ["/", "/markets", "/strategies", "/backtesting", "/optimisation", "/paper", "/trades", "/analytics", "/risk", "/watchlist", "/calendar", "/data-sources", "/settings"];
(async () => {
  const b = await chromium.launch();
  const p = await (await b.newContext({ viewport: { width: 390, height: 800 } })).newPage();
  for (const r of routes) {
    await p.goto("http://localhost:3100" + r, { waitUntil: "networkidle" });
    await p.waitForTimeout(900);
    const info = await p.evaluate(() => {
      const w = window.innerWidth;
      const bad = [...document.querySelectorAll("body *")].filter((e) => e.getBoundingClientRect().right > w + 1 && !e.closest("table, .overflow-x-auto, [role=dialog]")).slice(0, 3).map((e) => e.tagName + "." + String(e.className).slice(0, 50));
      return { scrollW: document.documentElement.scrollWidth, w, bad };
    });
    console.log(r.padEnd(14), info.scrollW > info.w + 1 ? "OVERFLOW" : "ok      ", info.scrollW, info.bad.join(" ; "));
  }
  await b.close();
})();
