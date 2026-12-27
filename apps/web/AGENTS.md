<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
Act as the lead full-stack engineer, Python engineer, AI integration engineer, database architect, QA engineer, and UI/UX engineer for AURA.

Your task is to inspect the existing AURA repository, understand what has already been implemented, and continue building the complete application.

**IMPORTANT: Gemini API key has already been provided to this project. Do not ask me for it again.**

## 1. First: Inspect the existing project

Before changing anything:

- Inspect the entire project structure.
- Read the existing documentation and progress reports.
- Inspect the frontend, backend, database schema, API routes, and environment configuration.
- Identify existing Gemini integration and verify how it is configured without displaying or logging the secret.
- Identify what is complete, incomplete, broken, duplicated, or missing.
- Preserve working implementations.
- Do not rebuild working features unnecessarily.

Create or update `PROJECT_PROGRESS.md` with the actual findings.

## 2. Gemini AI integration

Gemini should be a major intelligence layer throughout AURA.

Use the existing Gemini API key configuration. Do not hardcode the key, expose it in frontend code, print it in logs, or commit it.

Implement and verify:

- AI Command Center.
- Context-aware conversations.
- Market-data explanations using verified data supplied by AURA.
- Strategy explanations and improvement suggestions.
- Backtest report analysis.
- Risk and performance explanations.
- Error and system diagnostics.
- Natural-language assistance for navigating AURA.
- Structured AI responses where appropriate.
- Conversation history.
- Loading, timeout, rate-limit, and API error handling.

Gemini must distinguish between:
1. Verified market data.
2. Historical backtest results.
3. Paper-trading results.
4. Synthetic test data.
5. AI-generated hypotheses.

Never invent market prices, trade records, backtest statistics, or account balances.

Gemini may suggest strategy changes, but must never silently modify or activate a strategy. Require user approval.

## 3. MT5 market-data connection

Build the MT5 integration as a read-only market-data connection.

Implement:

- MT5 connection status.
- Terminal availability checks.
- Broker and account metadata where safely available.
- Dynamic broker symbol discovery.
- XAUUSD and broker-supported Forex pairs.
- Historical candle retrieval.
- Current quote monitoring.
- Timeframe selection.
- Data freshness indicators.
- Missing candle detection.
- Data validation and error reporting.
- Historical data coverage information.

Use the official Python MetaTrader 5 integration where supported.

Do not pretend that a mock connection is a real MT5 connection. Clearly distinguish mock tests from verified terminal connectivity.

Do not implement broker order placement or real-money execution.

## 4. Strategy Lab

Build a complete visual strategy configuration system.

Users should be able to:

- Create strategies.
- Edit strategies.
- Duplicate strategies.
- Save and archive strategies.
- Select symbols and timeframes.
- Configure entry and exit conditions.
- Configure stop-loss and take-profit rules for simulations.
- Combine conditions with AND, OR, and NOT.
- Configure indicators and price-action conditions.
- Review strategy logic before saving.

Support indicators and concepts such as RSI, MACD, EMA, SMA, ATR, BOS, CHoCH, liquidity sweeps, fair value gaps, order blocks, and support/resistance.

Define every condition precisely. Do not interpret vague descriptions as executable rules without clarification.

## 5. Backtesting engine

Implement historical strategy testing using actual available MT5 historical data.

Include:

- Symbol and timeframe selection.
- Strategy selection.
- Historical date range.
- Virtual starting balance.
- Simulated risk settings.
- Spread, slippage, commission, and applicable costs.
- Trade history.
- Equity curve.
- Drawdown.
- Win rate.
- Profit factor.
- Net simulated P&L.
- Average win and loss.
- Performance breakdown.
- Data quality and coverage information.

Prevent look-ahead bias and duplicate signal processing.

Clearly label results as historical simulations, not predictions or guaranteed future performance.

## 6. Paper-trading engine

Build a separate virtual trading environment that uses current MT5 market data.

Include:

- Virtual accounts.
- Virtual balances.
- Strategy selection.
- Start, pause, resume, and stop controls.
- Simulated positions.
- Simulated entries and exits.
- Simulated stop-loss and take-profit.
- Realized and unrealized P&L.
- Simulated transaction costs.
- Trade history.
- Performance analytics.
- Persistent state after application restarts.

Enforce simulation risk limits on the server.

This must remain paper trading. Never send orders to a real broker.

## 7. Analytics and Risk Center

Build dashboards for:

- Performance overview.
- Trade history.
- Equity curves.
- Drawdown.
- Daily and monthly simulated performance.
- Strategy comparisons.
- Risk exposure.
- Maximum simulated loss.
- Consecutive wins and losses.
- Performance breakdowns.

Use actual stored simulation and backtest records. Do not generate fake statistics to populate production dashboards.

## 8. Application interface

Create a polished professional trading-research terminal.

Navigation:

1. Overview
2. AI Command Center
3. Market Explorer
4. Charts
5. Strategy Lab
6. Backtesting
7. Paper Trading
8. Analytics
9. Risk Center
10. History
11. MT5 Connection
12. Settings

Use a consistent dark interface, clear typography, professional charts, responsive layouts, reusable components, loading states, empty states, and meaningful error messages.

Avoid unnecessary visual effects and clutter.

## 9. Database and security

Inspect the existing Supabase schema before creating migrations.

Implement or improve:

- Authentication and authorization.
- User-owned strategies.
- Strategy versions.
- Backtest records.
- Simulation accounts.
- Simulated positions and trades.
- Performance records.
- AI conversation history.
- Activity records.
- Appropriate indexes and constraints.
- Row Level Security policies.

Do not duplicate existing tables or destroy existing data.

Keep API keys server-side and validate all important operations.

## 10. Testing and verification

Test each module independently and then test the complete application.

Run:

- Backend tests.
- Frontend tests.
- TypeScript checks.
- Lint checks.
- Production build.
- API integration tests.
- Database and RLS checks.
- Gemini integration tests.
- MT5 adapter tests.
- Strategy-engine tests.
- Backtesting tests.
- Paper-trading tests.

Use mocks only for isolated automated tests. Do not report mocked tests as real external integrations.

Fix errors before moving forward.

## 11. Documentation and owner responsibilities

Create or update:

- `PROJECT_PROGRESS.md`
- `docs/ARCHITECTURE.md`
- `docs/MT5_SETUP.md`
- `docs/MARKET_DATA.md`
- `docs/GEMINI_SETUP.md`
- `docs/SUPABASE_SETUP.md`
- `docs/TESTING.md`
- `docs/DEPLOYMENT.md`
- `docs/OWNER_SETUP_CHECKLIST.md`

Clearly identify what I must configure manually, what credentials or external services are needed, and how I can verify each connection.

## 12. Execution instructions

Do not just give me a plan or a list of suggestions.

Work directly in the existing repository.

Proceed in milestones:

1. Inspect existing implementation.
2. Identify missing functionality.
3. Complete Gemini integration.
4. Complete MT5 market-data integration.
5. Complete data management.
6. Complete Strategy Lab.
7. Complete backtesting.
8. Complete paper trading.
9. Complete analytics and risk management.
10. Complete database integration.
11. Complete frontend integration.
12. Test, debug, and document everything.

After each milestone:

- Run relevant tests.
- Fix errors.
- Update `PROJECT_PROGRESS.md`.
- Record anything blocked by missing credentials or external setup.
- Continue with the next milestone where possible.

Do not stop after generating files or building the UI. Verify that the frontend, backend, database, and integrations actually work together.

Ask me before destructive changes, paid services, or changes to external accounts.

## 13. Final report

When finished, provide:

- What was already implemented.
- What you implemented.
- What works and has been tested.
- What was tested with real external services.
- What still needs my manual configuration.
- Any known bugs or limitations.
- Exact commands to start and test the application.
- Remaining tasks, in priority order.

**Start by inspecting the existing repository. Then implement the application, not just its documentation.**