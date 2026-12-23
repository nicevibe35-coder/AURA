"""Read a candle CSV file, validate it and normalise it to UTC.

Principles:
  * Never invent or silently repair data. Bad rows are rejected and counted in the report.
  * Never guess ambiguous dates (such as 03/04/2026). Only unambiguous formats are accepted.
  * Never guess a time zone for local times that are ambiguous or do not exist (daylight-saving changes).
"""
import csv
import io
import re
from dataclasses import dataclass

import pandas as pd

from engine.data.quality import DataQualityReport, find_gaps
from engine.data.timeframes import CANDLE_COLUMNS, OHLCV, TIMEFRAME_MINUTES, timeframe_delta
from engine.errors import DataValidationError
from engine.markets import MARKETS

MAX_BYTES = 100 * 1024 * 1024
MAX_ROWS = 2_000_000

TIME_ALIASES = {"time", "timestamp", "datetime", "date time", "date_time", "gmt time", "local time", "utc", "dt"}
COLUMN_ALIASES = {
    "open": {"open", "o", "open price", "openprice"},
    "high": {"high", "h", "high price", "highprice"},
    "low": {"low", "l", "low price", "lowprice"},
    "close": {"close", "c", "close price", "closeprice"},
    "volume": {"volume", "vol", "tick volume", "tickvol", "tick_volume", "tickvolume"},
}

# Only formats that cannot be misread. Day-first and month-first slash dates are deliberately absent.
TIMESTAMP_FORMATS = ["ISO8601", "%Y.%m.%d %H:%M:%S", "%Y.%m.%d %H:%M", "%Y/%m/%d %H:%M:%S", "%Y/%m/%d %H:%M", "%Y%m%d %H:%M:%S", "%Y%m%d %H:%M"]
TZ_SUFFIX = re.compile(r"(?:Z|[+-]\d{2}:?\d{2})$")


@dataclass
class LoadedCandles:
    candles: pd.DataFrame      # columns: timestamp (UTC), open, high, low, close, volume
    report: DataQualityReport


def _clean_header(name: str) -> str:
    return re.sub(r"[<>]", "", str(name)).strip().lower()


def _decode(content: bytes | str) -> str:
    if isinstance(content, str):
        return content
    if len(content) > MAX_BYTES:
        raise DataValidationError(f"File is larger than the {MAX_BYTES // (1024 * 1024)} MB limit.")
    try:
        return content.decode("utf-8-sig")
    except UnicodeDecodeError:
        raise DataValidationError("File is not valid UTF-8 text. Export it again as a UTF-8 CSV.") from None


def _sniff_delimiter(text: str) -> str:
    try:
        return csv.Sniffer().sniff(text[:4096], delimiters=",;\t|").delimiter
    except csv.Error:
        return ","


def _map_columns(frame: pd.DataFrame) -> pd.DataFrame:
    frame = frame.rename(columns=_clean_header)
    names = list(frame.columns)
    found: dict[str, str] = {}
    for target, aliases in COLUMN_ALIASES.items():
        match = [n for n in names if n in aliases]
        if match:
            found[target] = match[0]
    missing = [c for c in ("open", "high", "low", "close") if c not in found]
    if missing:
        raise DataValidationError(f"Missing required column(s): {', '.join(missing)}. Found columns: {', '.join(names)}")

    if "date" in names and "time" in names:                # MetaTrader style: separate Date and Time columns
        stamp = frame["date"].str.strip() + " " + frame["time"].str.strip()
    else:
        time_col = next((n for n in names if n in TIME_ALIASES), None) or ("date" if "date" in names else None)
        if time_col is None:
            raise DataValidationError(f"No timestamp column found. Expected one of: time, timestamp, datetime, or date + time. Found: {', '.join(names)}")
        stamp = frame[time_col].str.strip()

    out = pd.DataFrame({"raw_timestamp": stamp})
    for target in OHLCV:
        out[target] = frame[found[target]] if target in found else None
    return out


def _parse_timestamps(raw: pd.Series, source_timezone: str, report: DataQualityReport) -> pd.Series:
    """Return UTC timestamps (NaT where a row cannot be parsed unambiguously)."""
    has_tz = raw.str.contains(TZ_SUFFIX, na=False)
    if has_tz.any() and not has_tz.all():
        raise DataValidationError("Timestamps mix values with and without a UTC offset. Use one consistent format.")

    best, best_ok = None, -1
    for fmt in TIMESTAMP_FORMATS:
        if fmt == "ISO8601":
            parsed = pd.to_datetime(raw, format="ISO8601", errors="coerce", utc=bool(has_tz.all()))
        else:
            parsed = pd.to_datetime(raw, format=fmt, errors="coerce")
        ok = int(parsed.notna().sum())
        if ok > best_ok:
            best, best_ok = parsed, ok
    if best is None or best_ok == 0:
        raise DataValidationError("Could not read any timestamps. Use ISO format (2026-01-02 10:05:00) or 2026.01.02 10:05. Day-first and month-first dates are not accepted because they are ambiguous.")

    if has_tz.all():
        return best.dt.tz_convert("UTC")
    try:
        local = best.dt.tz_localize(source_timezone, ambiguous="NaT", nonexistent="NaT")
    except Exception:
        raise DataValidationError(f"Unknown time zone '{source_timezone}'. Use a name like UTC, Europe/London or America/New_York.") from None
    lost = int(local.isna().sum() - best.isna().sum())
    if lost:
        report.rejected_reasons["ambiguous_or_nonexistent_local_time"] = lost
    return local.dt.tz_convert("UTC")


def _detect_timeframe(timestamps: pd.Series, expected: str | None) -> str:
    if len(timestamps) >= 3:
        spacing = timestamps.diff().dropna().dt.total_seconds().div(60).round().astype(int)
        common = int(spacing.mode().iloc[0])
        by_minutes = {v: k for k, v in TIMEFRAME_MINUTES.items()}
        if common not in by_minutes:
            raise DataValidationError(f"Most candles are {common} minutes apart, which is not a supported timeframe ({', '.join(TIMEFRAME_MINUTES)}).")
        detected = by_minutes[common]
        if expected and expected != detected:
            raise DataValidationError(f"You said the file is {expected}, but its candles are spaced like {detected}.")
        return detected
    if expected:
        return expected
    raise DataValidationError("Too few rows to detect the timeframe. Please state it explicitly.")


def parse_candles_csv(
    content: bytes | str,
    *,
    source_timezone: str = "UTC",
    market_class: str = "Forex",
    expected_timeframe: str | None = None,
    timestamp_convention: str = "open",
    max_invalid_fraction: float = 0.01,
    max_rows: int = MAX_ROWS,
) -> LoadedCandles:
    if timestamp_convention not in ("open", "close"):
        raise DataValidationError("timestamp_convention must be 'open' or 'close'.")
    if expected_timeframe is not None:
        timeframe_delta(expected_timeframe)

    text = _decode(content)
    if not text.strip():
        raise DataValidationError("The file is empty.")
    try:
        raw = pd.read_csv(io.StringIO(text), sep=_sniff_delimiter(text), dtype=str, skipinitialspace=True, on_bad_lines="skip")
    except Exception:
        raise DataValidationError("The file could not be read as a CSV table.") from None
    if raw.empty:
        raise DataValidationError("The file has a header but no data rows.")
    if len(raw) > max_rows:
        raise DataValidationError(f"File has {len(raw):,} rows. The limit is {max_rows:,}.")

    report = DataQualityReport(rows_read=len(raw), source_timezone=source_timezone, timestamp_convention=timestamp_convention)
    frame = _map_columns(raw)
    report.has_volume = bool(frame["volume"].notna().any())

    frame["timestamp"] = _parse_timestamps(frame["raw_timestamp"], source_timezone, report)
    decimal_comma = text.count(";") > text.count(",") and not frame["close"].str.contains(r"\.", na=False).any()
    for col in OHLCV:
        values = frame[col]
        if decimal_comma and values is not None:
            values = values.str.replace(",", ".", regex=False)
        frame[col] = pd.to_numeric(values, errors="coerce")
    if not report.has_volume:
        frame["volume"] = 0.0
        report.warnings.append("No volume column found. Volume is set to 0 and must not be used.")

    # Reject bad rows, recording the first reason for each.
    o, h, l, c, v = (frame[k] for k in OHLCV)
    reasons = pd.Series("", index=frame.index)
    for reason, bad in [
        ("bad_timestamp", frame["timestamp"].isna()),
        ("bad_number", o.isna() | h.isna() | l.isna() | c.isna()),
        ("non_positive_price", (o <= 0) | (h <= 0) | (l <= 0) | (c <= 0)),
        ("ohlc_inconsistent", (h < pd.concat([o, c, l], axis=1).max(axis=1)) | (l > pd.concat([o, c, h], axis=1).min(axis=1))),
        ("negative_volume", v < 0),
    ]:
        reasons = reasons.mask((reasons == "") & bad, reason)
    for reason, count in reasons[reasons != ""].value_counts().items():
        report.rejected_reasons[reason] = report.rejected_reasons.get(reason, 0) + int(count)
    report.rows_rejected = sum(report.rejected_reasons.values())
    good = frame[reasons == ""].copy()

    if good.empty:
        raise DataValidationError("No valid rows. Reasons: " + ", ".join(f"{k}={n}" for k, n in report.rejected_reasons.items()), [f"{k}: {n} rows" for k, n in report.rejected_reasons.items()])
    if report.rows_rejected / report.rows_read > max_invalid_fraction:
        raise DataValidationError(
            f"{report.rows_rejected} of {report.rows_read} rows are invalid ({report.rows_rejected / report.rows_read:.1%}), above the {max_invalid_fraction:.0%} limit. Fix the file and upload it again.",
            [f"{k}: {n} rows" for k, n in report.rejected_reasons.items()],
        )
    if report.rows_rejected:
        report.warnings.append(f"{report.rows_rejected} invalid rows were rejected: " + ", ".join(f"{k}={n}" for k, n in report.rejected_reasons.items()))

    # Order, then duplicates (identical ones removed, conflicting ones: first kept).
    good["_order"] = range(len(good))
    report.was_unsorted = not good["timestamp"].is_monotonic_increasing
    if report.was_unsorted:
        report.warnings.append("Rows were not in time order and have been sorted.")
    good = good.sort_values(["timestamp", "_order"], kind="stable")
    duplicated = good.duplicated("timestamp", keep="first")
    if duplicated.any():
        same = good.duplicated(["timestamp", *OHLCV], keep="first")
        report.duplicates_removed = int(same.sum())
        report.conflicting_duplicates = int((duplicated & ~same).sum())
        good = good[~duplicated]
        if report.conflicting_duplicates:
            report.warnings.append(f"{report.conflicting_duplicates} timestamps appeared more than once with different values. The first row for each was kept.")
    good = good[CANDLE_COLUMNS].reset_index(drop=True)

    report.timeframe = _detect_timeframe(good["timestamp"], expected_timeframe)
    if timestamp_convention == "close":
        good["timestamp"] = good["timestamp"] - timeframe_delta(report.timeframe)
        report.warnings.append("Timestamps were treated as candle CLOSE times and shifted back to open times.")

    closes_on_weekends = market_class != "Crypto" and MARKETS_CLASS_CLOSES.get(market_class, True)
    gaps, missing, unexpected, closures = find_gaps(good["timestamp"], report.timeframe, closes_on_weekends)
    report.gaps, report.missing_bars, report.unexpected_gaps, report.expected_closures = gaps, missing, unexpected, closures
    if unexpected:
        report.warnings.append(f"{unexpected} unexpected gap(s) with about {missing} missing candles. Backtests across gaps may be unreliable.")

    report.rows_valid = len(good)
    report.start, report.end = good["timestamp"].iloc[0].isoformat(), good["timestamp"].iloc[-1].isoformat()
    return LoadedCandles(candles=good, report=report)


MARKETS_CLASS_CLOSES = {spec.market_class: spec.closes_on_weekends for spec in MARKETS.values()}
