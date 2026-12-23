const { chromium } = require("playwright");

const BASE = "http://localhost:3100";
const routes = ["/", "/markets", "/strategies", "/backtesting", "/optimisation", "/paper", "/trades", "/analytics", "/risk", "/watchlist", "/calendar", "/data-sources", "/settings"];
const results = [];
const check = (name, ok, detail = "") => { results.push({ name, ok, detail }); console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? "  -> " + detail : ""}`); };

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  const errors = [];
  page.on("console", (m) => { if (m.type() === "error") errors.push(m.text().slice(0, 200)); });
  page.on("pageerror", (e) => errors.push("PAGEERROR " + e.message.slice(0, 200)));

  // 1. every route renders a heading after loading skeleton
  for (const r of routes) {
    const before = errors.length;
    await page.goto(BASE + r, { waitUntil: "networkidle" });
    await page.waitForSelector("h1", { timeout: 5000 }).catch(() => {});
    await page.waitForTimeout(900);
    const h1 = await page.locator("h1").first().textContent().catch(() => null);
    check(`route ${r} renders`, !!h1, h1 || "no h1");
    check(`route ${r} no console errors`, errors.length === before, errors.slice(before).join(" | "));
  }

  // 2. theme toggle
  await page.goto(BASE + "/", { waitUntil: "networkidle" });
  await page.getByRole("radio", { name: "Dark theme" }).first().click();
  check("theme switches to dark", (await page.evaluate(() => document.documentElement.dataset.theme)) === "dark");
  await page.reload({ waitUntil: "networkidle" });
  check("dark theme persists after reload", (await page.evaluate(() => document.documentElement.dataset.theme)) === "dark");
  await page.getByRole("radio", { name: "Light theme" }).first().click();

  // 3. sidebar navigation
  await page.getByRole("link", { name: "Analytics" }).first().click();
  await page.waitForURL("**/analytics");
  check("sidebar navigates to Analytics", page.url().endsWith("/analytics"));

  // 4. Strategy Lab: create with validation
  await page.goto(BASE + "/strategies", { waitUntil: "networkidle" });
  await page.waitForTimeout(700);
  await page.getByRole("button", { name: "New strategy" }).first().click();
  await page.getByRole("button", { name: "Save strategy" }).isDisabled().then((d) => check("save disabled while pristine", d));
  await page.getByLabel("Name").fill("ab");
  await page.getByRole("button", { name: "Save strategy" }).click();
  check("short name shows validation error", await page.getByText("Name is required, 3 to 60 characters.").isVisible());
  await page.getByLabel("Name").fill("My Test Strategy");
  await page.getByRole("button", { name: "Save strategy" }).click();
  await page.waitForTimeout(400);
  check("new strategy appears in list", await page.getByRole("heading", { name: "My Test Strategy" }).isVisible());
  // duplicate
  await page.getByRole("button", { name: "Duplicate My Test Strategy" }).click();
  check("duplicate creates copy", await page.getByRole("heading", { name: "My Test Strategy (2)" }).isVisible());
  // delete with confirm
  await page.getByRole("button", { name: "Delete My Test Strategy (2)" }).click();
  await page.getByRole("button", { name: "Delete strategy" }).click();
  await page.waitForTimeout(300);
  check("delete removes strategy", (await page.getByRole("heading", { name: "My Test Strategy (2)" }).count()) === 0);
  // Escape closes dialog and discard prompt
  await page.getByRole("button", { name: "New strategy" }).first().click();
  await page.getByLabel("Name").fill("Draft thing");
  await page.keyboard.press("Escape");
  check("escape with edits asks to discard", await page.getByText("Discard unsaved changes?").isVisible());
  await page.getByRole("button", { name: "Discard" }).click();

  // 5. Backtesting: run, validation, results
  await page.goto(BASE + "/backtesting", { waitUntil: "networkidle" });
  await page.getByRole("button", { name: "Sample preview" }).click();
  await page.waitForTimeout(700);
  const rowsBefore = await page.locator("table").last().locator("tbody tr").count();
  await page.getByLabel("To").fill("2026-12-30");
  check("future end date shows error and disables run", (await page.getByRole("button", { name: "Run backtest" }).isDisabled()) && (await page.getByText(/cannot be after/).isVisible()));
  await page.getByLabel("To").fill("2026-12-15");
  await page.getByRole("button", { name: "Run backtest" }).click();
  check("progress shown while running", await page.getByText("Running…").isVisible());
  await page.getByText(/Run complete in/).waitFor({ timeout: 8000 });
  check("run completes and shows results", await page.getByText(/SAMPLE results/).first().isVisible());
  const rowsAfter = await page.locator("table").last().locator("tbody tr").count();
  check("new run added to the runs table", rowsAfter === rowsBefore + 1, `${rowsBefore} -> ${rowsAfter}`);
  // short range fails
  await page.getByLabel("From").fill("2026-12-10");
  await page.getByLabel("To").fill("2026-12-12");
  await page.getByRole("button", { name: "Run backtest" }).click();
  await page.getByText("Backtest failed").waitFor({ timeout: 8000 });
  check("too-short range gives clear error state", await page.getByText(/at least 7 days/).isVisible());
  // compare
  await page.getByLabel(/^Compare /).nth(0).check();
  await page.getByLabel(/^Compare /).nth(1).check();
  await page.waitForTimeout(500);
  check("compare view appears with 2 runs", await page.getByText("Comparing 2 runs").isVisible());
  // cancel
  await page.getByLabel("From").fill("2026-07-01");
  await page.getByLabel("To").fill("2026-12-15");
  await page.getByRole("button", { name: "Run backtest" }).click();
  await page.getByRole("button", { name: "Cancel run" }).click();
  check("cancel stops a running backtest", await page.getByRole("button", { name: "Run backtest" }).isVisible());

  // 6. Paper trading: validation, market order, close
  await page.goto(BASE + "/paper", { waitUntil: "networkidle" });
  await page.getByRole("button", { name: "Sample preview" }).click();
  await page.waitForTimeout(700);
  await page.getByRole("button", { name: /Buy XAUUSD/ }).click();
  check("missing stop loss shows error", await page.getByText("A stop loss is required.").isVisible());
  await page.getByLabel("Stop loss").fill("2700");
  await page.getByRole("button", { name: /Buy XAUUSD/ }).click();
  check("buy stop above entry rejected", await page.getByText(/stop must be below/).isVisible());
  await page.getByLabel("Stop loss").fill("2630");
  await page.getByRole("button", { name: /Buy XAUUSD/ }).click();
  await page.waitForTimeout(300);
  // 2 open already + 1 -> 3 allowed (limit 3)
  check("order placed within position limit", await page.getByText(/Simulated buy filled/).isVisible());
  await page.getByLabel("Stop loss").fill("2630");
  await page.getByRole("button", { name: /Buy XAUUSD/ }).click();
  await page.waitForTimeout(300);
  check("4th position blocked by risk limit", await page.getByText(/Risk limit: 3 open positions/).isVisible());
  await page.getByRole("button", { name: "Close" }).first().click();
  await page.waitForTimeout(300);
  check("closing moves position to closed table", await page.getByText("Position closed").isVisible());

  // 7. Markets: filter + watchlist toggle
  await page.goto(BASE + "/markets", { waitUntil: "networkidle" });
  await page.waitForTimeout(700);
  await page.getByLabel("Market class").selectOption("Crypto");
  check("class filter narrows to 2 rows", (await page.locator("tbody tr").count()) === 2);
  await page.getByLabel("Search instruments").fill("zzzz");
  check("no-match shows empty state", await page.getByText("No instruments match").isVisible());
  await page.getByLabel("Search instruments").fill("");
  await page.getByLabel("Market class").selectOption("all");
  await page.getByRole("button", { name: "Add EURUSD to watchlist" }).waitFor().catch(() => {});

  // 8. Global search
  await page.getByLabel("Global search").fill("XAU");
  check("global search shows result", await page.getByRole("button", { name: /XAUUSD/ }).first().isVisible());

  // 9. Table sort + trades export
  await page.goto(BASE + "/trades", { waitUntil: "networkidle" });
  await page.waitForTimeout(700);
  await page.getByRole("button", { name: "P&L" }).first().click();
  const first = await page.locator("tbody tr").first().textContent();
  await page.getByRole("button", { name: "P&L" }).first().click();
  const second = await page.locator("tbody tr").first().textContent();
  check("clicking a header re-sorts the table", first !== second);
  const [dl] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Export CSV" }).click()]);
  check("CSV export downloads a file", dl.suggestedFilename() === "aura-sample-trades.csv");
  await page.locator("tbody tr").first().click();
  check("row click opens trade drawer", await page.getByRole("dialog").isVisible());
  await page.keyboard.press("Escape");

  // 10. Responsive: mobile drawer
  await page.setViewportSize({ width: 390, height: 800 });
  await page.goto(BASE + "/", { waitUntil: "networkidle" });
  await page.waitForTimeout(700);
  check("sidebar hidden on mobile", !(await page.locator("aside").isVisible()));
  await page.getByRole("button", { name: "Open navigation" }).click();
  check("mobile nav drawer opens", await page.getByRole("dialog", { name: "Navigation" }).isVisible());
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
  check("no horizontal page scroll on mobile", !overflow);

  await page.screenshot({ path: "/tmp/claude-0/-home-claude/cfcd28b1-b2b8-5f70-9835-edbeb8f31255/scratchpad/mobile.png" });
  await browser.close();
  const failed = results.filter((r) => !r.ok);
  console.log(`\n${results.length - failed.length}/${results.length} checks passed`);
  process.exit(failed.length ? 1 : 0);
})().catch((e) => { console.error("SCRIPT ERROR", e.message); process.exit(2); });
