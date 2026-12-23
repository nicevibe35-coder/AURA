const { chromium } = require("playwright");
const CSV = process.argv[2];
let pass = 0, fail = 0;
const check = (name, ok, extra = "") => { (ok ? pass++ : fail++); console.log(`${ok ? "PASS" : "FAIL"}  ${name} ${ok ? "" : extra}`); };
(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage();
  const errors = [];
  page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
  page.on("pageerror", (e) => errors.push(String(e)));
  const base = "http://localhost:3100";

  await page.goto(base + "/data-sources");
  await page.getByText("Upload candle CSV").waitFor();
  check("data-sources engine mode shows upload", true);
  await page.setInputFiles('input[type=file]', CSV);
  await page.getByRole("button", { name: /Validate and store/ }).click();
  await page.getByText(/Stored 6,000 15M candles/).waitFor({ timeout: 30000 });
  check("CSV uploaded and validated", true);
  check("dataset listed", await page.getByText("6,000 candles").first().isVisible());

  // bad file is refused with a readable message
  const fs = require("fs"); fs.writeFileSync("/tmp/bad.csv", "a,b\n1,2\n");
  await page.setInputFiles('input[type=file]', "/tmp/bad.csv");
  await page.getByRole("button", { name: /Validate and store/ }).click();
  await page.locator('text=/could not|missing|column|valid|Could not/i').first().waitFor({ timeout: 15000 });
  check("bad CSV shows an error, nothing crashes", true);

  await page.goto(base + "/backtesting");
  await page.getByText("Real engine run").waitFor();
  await page.getByRole("button", { name: /New engine strategy/ }).click();
  await page.getByRole("checkbox").first().uncheck();
  await page.getByLabel("Min wick ratio").fill("0.2");
  await page.getByRole("button", { name: "Save strategy" }).click();
  await page.getByRole("option", { name: /XAUUSD structure/ }).waitFor({ state: "attached", timeout: 10000 });
  check("strategy created via API", true);
  await page.getByRole("button", { name: /Run backtest/ }).click();
  await page.getByText(/Engine result\./).waitFor({ timeout: 60000 });
  check("engine backtest result shown", true);
  check("no SAMPLE banner in engine mode", (await page.getByText("SAMPLE results").count()) === 0);
  check("no SAMPLE tags on engine metrics/charts", (await page.locator("main").getByText("SAMPLE", {exact: true}).count()) === 0);
  check("limitations listed", await page.getByText("Limitations of this result").isVisible());
  check("trades table has rows", (await page.locator("table tbody tr").count()) >= 1);
  await page.screenshot({ path: process.argv[3] + "/engine_backtest.png", fullPage: true });

  await page.goto(base + "/optimisation");
  await page.getByText("Grid search").first().waitFor();
  await page.getByLabel("Minimum training trades").fill("1");
  await page.getByRole("button", { name: /Run optimisation/ }).click();
  await page.getByText(/Top parameter sets/).waitFor({ timeout: 90000 });
  check("optimisation ran with train/test columns", await page.getByText("Test PF").isVisible());
  check("multiple-testing warning shown", await page.getByText(/parameter sets were tried/).first().isVisible());

  await page.goto(base + "/paper");
  await page.getByText("New replay account").waitFor();
  await page.getByRole("button", { name: "Create account" }).click();
  await page.getByText("Replay accounts").waitFor();
  await page.getByRole("button", { name: /Advance/ }).first().click();
  await page.getByText(/trades$/).first().waitFor({ timeout: 60000 });
  await page.getByRole("button", { name: "Details" }).first().click();
  await page.locator("text=/: trades/").waitFor({ timeout: 10000 });
  check("paper replay advanced and shows trades", (await page.locator("table tbody tr").count()) > 0);
  check("paper states no real orders", await page.getByText(/no real order can be placed/).isVisible());

  await page.getByRole("button", { name: "Sample preview" }).click();
  check("sample preview still available", await page.getByText(/SAMPLE|sample/).first().isVisible());

  await page.goto(base + "/login");
  check("login page explains demo mode", await page.getByText("Demo mode.").isVisible());

  const real = errors.filter((e) => !/favicon/.test(e) && !/status of 422/.test(e));
  check("no console errors", real.length === 0, JSON.stringify(real.slice(0, 3)));
  console.log(`\n${pass} passed, ${fail} failed`);
  await browser.close();
  process.exit(fail ? 1 : 0);
})();
