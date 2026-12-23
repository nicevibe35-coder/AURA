"""Local historical data storage: one Parquet file per (symbol, timeframe, source), queried with DuckDB.

Candles are never stored in Supabase. Each dataset has a small ".meta.json" file next to it holding
its coverage and data-quality report, which is what the Data Sources page shows.
"""
import json
import os
import re
from dataclasses import dataclass
from pathlib import Path

import duckdb
import pandas as pd

from engine.data.quality import DataQualityReport
from engine.data.timeframes import CANDLE_COLUMNS, TIMEFRAME_MINUTES
from engine.errors import AuraError, DataValidationError

NAME_PATTERN = re.compile(r"^[A-Za-z0-9][A-Za-z0-9_-]{0,29}$")   # no dots, slashes or spaces: blocks path tricks


@dataclass
class DatasetInfo:
    symbol: str
    timeframe: str
    source: str
    rows: int
    start: str
    end: str
    source_timezone: str
    stored_timezone: str
    quality: dict

    def to_dict(self) -> dict:
        return self.__dict__.copy()


def _check_name(label: str, value: str) -> str:
    if not NAME_PATTERN.match(value):
        raise DataValidationError(f"Invalid {label} '{value}'. Use 1 to 30 letters, digits, '-' or '_'.")
    return value


class ParquetStore:
    def __init__(self, root: str | Path):
        self.root = Path(root)
        self.root.mkdir(parents=True, exist_ok=True)

    def _paths(self, symbol: str, timeframe: str, source: str) -> tuple[Path, Path]:
        symbol = _check_name("symbol", symbol).upper()
        if timeframe not in TIMEFRAME_MINUTES:
            raise DataValidationError(f"Unsupported timeframe '{timeframe}'.")
        source = _check_name("source", source)
        stem = f"{symbol}__{timeframe}__{source}"
        data, meta = self.root / f"{stem}.parquet", self.root / f"{stem}.meta.json"
        if data.resolve().parent != self.root.resolve():
            raise DataValidationError("Invalid dataset name.")
        return data, meta

    def save(self, symbol: str, timeframe: str, source: str, candles: pd.DataFrame, report: DataQualityReport) -> DatasetInfo:
        if list(candles.columns) != CANDLE_COLUMNS or candles.empty:
            raise DataValidationError("Candles must be a non-empty table with columns: " + ", ".join(CANDLE_COLUMNS))
        data_path, meta_path = self._paths(symbol, timeframe, source)
        # Write to a temporary file first, then rename, so a crash never leaves a half-written dataset.
        tmp_data, tmp_meta = data_path.with_suffix(".parquet.tmp"), meta_path.with_suffix(".json.tmp")
        candles.to_parquet(tmp_data, engine="pyarrow", index=False)
        info = DatasetInfo(symbol.upper(), timeframe, source, len(candles), candles["timestamp"].iloc[0].isoformat(), candles["timestamp"].iloc[-1].isoformat(), report.source_timezone, "UTC", report.to_dict())
        tmp_meta.write_text(json.dumps(info.to_dict(), indent=2))
        os.replace(tmp_data, data_path)
        os.replace(tmp_meta, meta_path)
        return info

    def info(self, symbol: str, timeframe: str, source: str) -> DatasetInfo:
        _, meta_path = self._paths(symbol, timeframe, source)
        if not meta_path.exists():
            raise AuraError(f"No stored dataset for {symbol} {timeframe} ({source}).")
        return DatasetInfo(**json.loads(meta_path.read_text()))

    def list(self) -> list[DatasetInfo]:
        return [DatasetInfo(**json.loads(p.read_text())) for p in sorted(self.root.glob("*.meta.json"))]

    def delete(self, symbol: str, timeframe: str, source: str) -> None:
        for path in self._paths(symbol, timeframe, source):
            path.unlink(missing_ok=True)

    def load(self, symbol: str, timeframe: str, source: str, start: pd.Timestamp | None = None, end: pd.Timestamp | None = None) -> pd.DataFrame:
        """Return candles with start <= open time < end, using DuckDB so large files are filtered on disk."""
        data_path, _ = self._paths(symbol, timeframe, source)
        if not data_path.exists():
            raise AuraError(f"No stored dataset for {symbol} {timeframe} ({source}).")
        query, params = "select * from read_parquet(?)", [str(data_path)]
        clauses = []
        if start is not None:
            clauses.append("timestamp >= ?")
            params.append(pd.Timestamp(start).tz_convert("UTC").to_pydatetime())
        if end is not None:
            clauses.append("timestamp < ?")
            params.append(pd.Timestamp(end).tz_convert("UTC").to_pydatetime())
        if clauses:
            query += " where " + " and ".join(clauses)
        con = duckdb.connect(":memory:")
        try:
            con.execute("set TimeZone = 'UTC'")
            frame = con.execute(query + " order by timestamp", params).fetchdf()
        finally:
            con.close()
        frame["timestamp"] = pd.to_datetime(frame["timestamp"], utc=True)
        return frame[CANDLE_COLUMNS]
