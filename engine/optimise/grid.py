"""Grid-search optimiser with a chronological train/test split.

Rules that keep it honest:
  * Parameter sets are RANKED ONLY on the training period. The test period is never used to choose.
  * Test results are reported for the top candidates so you can see how much of the training result survives.
  * The test period is always LATER than the training period (no shuffling).
  * Each period is backtested on its own (cold start), so no information crosses the split.
  * The grid size is capped. Trying many combinations inflates the best training result by chance; this is reported.
"""
import itertools
from dataclasses import fields

import pandas as pd

from engine.backtest import BacktestConfig, run_backtest
from engine.errors import AuraError, ConfigError
from engine.strategies import StructureConfig, StructureStrategy
from engine.strategies.setups import SetupConfig

MAX_COMBINATIONS = 200
MAX_VALUES_PER_PARAMETER = 10
OBJECTIVES = {"profit_factor": "profit_factor", "net_pnl": "net_pnl", "expectancy_r": "expectancy_r"}


def allowed_parameters() -> set[str]:
    own = {f.name for f in fields(StructureConfig)} - {"setup", "exec_timeframe", "primary_htf", "secondary_htf"}
    return own | {f"setup.{f.name}" for f in fields(SetupConfig)}


def _apply(base: dict, params: dict) -> dict:
    cfg = {**base, "setup": dict(base.get("setup") or {})}
    for key, value in params.items():
        if key.startswith("setup."):
            cfg["setup"][key[6:]] = value
        else:
            cfg[key] = value
    return cfg


def _score(metrics: dict, objective: str):
    value = metrics.get(objective)
    return None if value is None else float(value)


def _row(metrics: dict) -> dict:
    keep = ("total_trades", "win_rate_pct", "net_pnl", "profit_factor", "expectancy_r", "max_drawdown_pct")
    return {k: metrics[k] for k in keep}


def grid_search(candles: pd.DataFrame, exec_timeframe: str, symbol: str, base_config: dict, grid: dict[str, list], backtest_config: BacktestConfig | None = None,
                *, objective: str = "profit_factor", train_fraction: float = 0.7, min_trades: int = 10, top_n: int = 5) -> dict:
    if objective not in OBJECTIVES:
        raise ConfigError(f"objective must be one of: {', '.join(OBJECTIVES)}")
    if not 0.3 <= train_fraction <= 0.9:
        raise ConfigError("train_fraction must be between 0.3 and 0.9")
    if not grid:
        raise ConfigError("Choose at least one parameter to vary.")
    unknown = [k for k in grid if k not in allowed_parameters()]
    if unknown:
        raise ConfigError("Cannot optimise: " + ", ".join(unknown))
    for k, values in grid.items():
        if not isinstance(values, list) or not 1 <= len(values) <= MAX_VALUES_PER_PARAMETER:
            raise ConfigError(f"'{k}' needs between 1 and {MAX_VALUES_PER_PARAMETER} values.")
    combos = list(itertools.product(*grid.values()))
    if len(combos) > MAX_COMBINATIONS:
        raise ConfigError(f"{len(combos)} combinations is more than the limit of {MAX_COMBINATIONS}. Use fewer parameters or values.")
    if len(candles) < 400:
        raise AuraError("At least 400 candles are needed for an optimisation.")

    candles = candles.reset_index(drop=True)
    cut = int(len(candles) * train_fraction)
    train, test = candles.iloc[:cut].reset_index(drop=True), candles.iloc[cut:].reset_index(drop=True)
    bt = backtest_config or BacktestConfig()

    def run(frame, params):
        cfg = StructureConfig.from_dict(_apply(base_config, params))
        return run_backtest(frame, exec_timeframe, StructureStrategy(cfg), symbol, bt).metrics

    rows, invalid = [], 0
    for values in combos:
        params = dict(zip(grid.keys(), values))
        try:
            metrics = run(train, params)
        except ConfigError:
            invalid += 1            # e.g. rr below min_rr: the combination is not allowed, so it is skipped and counted
            continue
        rows.append({"params": params, "train": _row(metrics), "score": _score(metrics, objective)})
    eligible = [r for r in rows if r["score"] is not None and r["train"]["total_trades"] >= min_trades]
    eligible.sort(key=lambda r: r["score"], reverse=True)
    top = eligible[:top_n]
    for r in top:
        r["test"] = _row(run(test, r["params"]))

    warnings = [f"{len(rows)} parameter sets were tried. The best training result among many tries is inflated by chance, so treat it with suspicion."]
    if invalid:
        warnings.append(f"{invalid} combination(s) were skipped because the settings are not allowed together.")
    if not eligible:
        warnings.append(f"No parameter set produced at least {min_trades} training trades with a defined {objective}.")
    else:
        best = top[0]
        t = best["test"]
        if t["total_trades"] < max(3, min_trades // 3):
            warnings.append(f"The best set made only {t['total_trades']} trade(s) in the test period: too few to judge.")
        test_score = _score({**t}, objective)
        if test_score is None or test_score < best["score"] * 0.5 or t["net_pnl"] <= 0:
            warnings.append("The best training result did not hold up in the test period. This is a typical sign of over-fitting.")
    return {
        "objective": objective, "train_fraction": train_fraction, "min_trades": min_trades,
        "train_period": [train["timestamp"].iloc[0].isoformat(), train["timestamp"].iloc[-1].isoformat()],
        "test_period": [test["timestamp"].iloc[0].isoformat(), test["timestamp"].iloc[-1].isoformat()],
        "combinations_tried": len(rows), "combinations_skipped": invalid, "eligible": len(eligible),
        "best": top[0] if top else None, "top": top, "all_train": sorted(rows, key=lambda r: (r["score"] is None, -(r["score"] or 0))),
        "warnings": warnings,
        "note": "Ranking uses the training period only. Test results are shown for information and never used to choose.",
    }
