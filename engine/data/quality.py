"""Data quality report produced when candles are loaded. Everything the loader changed or rejected is counted here."""
from dataclasses import asdict, dataclass, field

import pandas as pd

from engine.data.timeframes import timeframe_delta

MAX_GAPS_LISTED = 200


@dataclass
class Gap:
    after: str           # open time of the last candle before the gap (ISO, UTC)
    before: str          # open time of the first candle after the gap
    missing_bars: int


@dataclass
class DataQualityReport:
    rows_read: int = 0
    rows_valid: int = 0
    rows_rejected: int = 0
    rejected_reasons: dict[str, int] = field(default_factory=dict)
    duplicates_removed: int = 0         # identical repeated candles
    conflicting_duplicates: int = 0     # same timestamp, different values: the FIRST one is kept
    was_unsorted: bool = False
    timeframe: str | None = None
    source_timezone: str = "UTC"
    timestamp_convention: str = "open"
    start: str | None = None
    end: str | None = None
    unexpected_gaps: int = 0
    missing_bars: int = 0
    expected_closures: int = 0          # weekend closures that are not counted as problems
    gaps: list[Gap] = field(default_factory=list)   # first MAX_GAPS_LISTED unexpected gaps
    has_volume: bool = True
    warnings: list[str] = field(default_factory=list)

    def to_dict(self) -> dict:
        return asdict(self)


def covers_whole_saturday(start: pd.Timestamp, end: pd.Timestamp) -> bool:
    """True if the missing period [start, end) contains an entire Saturday (UTC)."""
    day = start.normalize()
    saturday = day + pd.Timedelta(days=(5 - day.weekday()) % 7)
    if saturday < start:
        saturday += pd.Timedelta(days=7)
    return saturday + pd.Timedelta(days=1) <= end


def find_gaps(timestamps: pd.Series, timeframe: str, closes_on_weekends: bool) -> tuple[list[Gap], int, int, int]:
    """Return (unexpected gaps, total missing bars, number of unexpected gaps, expected closures).

    Heuristic: for markets that close at weekends, a gap of at most 4 days that contains a whole
    Saturday is treated as a normal weekend/holiday closure. Anything else is reported.
    """
    delta = timeframe_delta(timeframe)
    ts = timestamps.reset_index(drop=True)
    diffs = ts.diff()
    unexpected: list[Gap] = []
    missing_total = 0
    unexpected_count = 0
    closures = 0
    for i in diffs[diffs > delta].index:
        start = ts[i - 1] + delta
        end = ts[i]
        if closes_on_weekends and (end - start) <= pd.Timedelta(days=4) and covers_whole_saturday(start, end):
            closures += 1
            continue
        missing = int((end - start) / delta)
        missing_total += missing
        unexpected_count += 1
        if len(unexpected) < MAX_GAPS_LISTED:
            unexpected.append(Gap(after=ts[i - 1].isoformat(), before=end.isoformat(), missing_bars=missing))
    return unexpected, missing_total, unexpected_count, closures
