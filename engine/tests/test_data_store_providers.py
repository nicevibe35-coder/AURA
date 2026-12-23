import pandas as pd
import pytest

from engine.data.csv_loader import parse_candles_csv
from engine.data.providers import TwelveDataProvider
from engine.data.store import ParquetStore
from engine.errors import AuraError, DataValidationError, ProviderError, ProviderNotConfigured
from engine.tests.helpers import make_candles, to_csv


@pytest.fixture
def stored(tmp_path):
    store = ParquetStore(tmp_path / "data")
    loaded = parse_candles_csv(to_csv(make_candles("2026-01-05 00:00", periods=288)), market_class="Metals")   # one day of 5M
    store.save("xauusd", "5M", "csv-upload", loaded.candles, loaded.report)
    return store, loaded


def test_round_trip_keeps_values_and_utc(stored):
    store, loaded = stored
    back = store.load("XAUUSD", "5M", "csv-upload")
    pd.testing.assert_frame_equal(back, loaded.candles, check_dtype=False)
    assert str(back["timestamp"].dt.tz) == "UTC"


def test_date_range_query_is_inclusive_start_exclusive_end(stored):
    store, _ = stored
    out = store.load("XAUUSD", "5M", "csv-upload", pd.Timestamp("2026-01-05 01:00", tz="UTC"), pd.Timestamp("2026-01-05 02:00", tz="UTC"))
    assert len(out) == 12
    assert out["timestamp"].iloc[0] == pd.Timestamp("2026-01-05 01:00", tz="UTC")
    assert out["timestamp"].iloc[-1] == pd.Timestamp("2026-01-05 01:55", tz="UTC")


def test_metadata_reports_coverage_and_quality(stored):
    store, _ = stored
    info = store.list()[0]
    assert (info.symbol, info.timeframe, info.rows, info.stored_timezone) == ("XAUUSD", "5M", 288, "UTC")
    assert info.start.startswith("2026-01-05T00:00") and info.quality["unexpected_gaps"] == 0


@pytest.mark.parametrize("bad", ["../evil", "a/b", "..", "x.parquet", "has space", "", "a" * 40])
def test_unsafe_names_are_rejected(stored, bad):
    store, loaded = stored
    with pytest.raises(DataValidationError):
        store.save(bad, "5M", "csv-upload", loaded.candles, loaded.report)
    with pytest.raises(DataValidationError):
        store.save("XAUUSD", "5M", bad, loaded.candles, loaded.report)


def test_loading_a_missing_dataset_is_a_clear_error(stored):
    store, _ = stored
    with pytest.raises(AuraError, match="No stored dataset"):
        store.load("EURUSD", "5M", "csv-upload")


def test_overwrite_and_delete(stored):
    store, loaded = stored
    store.save("XAUUSD", "5M", "csv-upload", loaded.candles.iloc[:10], loaded.report)
    assert len(store.load("XAUUSD", "5M", "csv-upload")) == 10
    store.delete("XAUUSD", "5M", "csv-upload")
    assert store.list() == []


# ---- provider (parsing only: no network, no key, no live service was contacted) ----
SAMPLE_PAYLOAD = {"meta": {"symbol": "TEST/USD"}, "status": "ok", "values": [
    {"datetime": "2026-01-05 00:05:00", "open": "11.0", "high": "12.0", "low": "10.0", "close": "11.5"},
    {"datetime": "2026-01-05 00:00:00", "open": "10.0", "high": "11.0", "low": "9.0", "close": "10.5"}]}


def test_provider_parses_documented_response_shape_and_sorts():
    out = TwelveDataProvider.parse_response(SAMPLE_PAYLOAD)
    assert list(out["open"]) == [10.0, 11.0] and out["timestamp"].is_monotonic_increasing
    assert (out["volume"] == 0).all()


def test_provider_error_payload_and_empty_payload_raise():
    with pytest.raises(ProviderError, match="apikey"):
        TwelveDataProvider.parse_response({"status": "error", "code": 401, "message": "bad apikey"})
    with pytest.raises(ProviderError):
        TwelveDataProvider.parse_response({"status": "ok", "values": []})


def test_provider_rejects_unreadable_rows_instead_of_storing_them():
    bad = {"status": "ok", "values": [{"datetime": "2026-01-05 00:00:00", "open": "x", "high": "1", "low": "1", "close": "1"}]}
    with pytest.raises(ProviderError, match="could not be read"):
        TwelveDataProvider.parse_response(bad)


def test_provider_without_key_reports_not_configured(monkeypatch):
    monkeypatch.delenv("TWELVE_DATA_API_KEY", raising=False)
    provider = TwelveDataProvider(http_get=lambda url, params: pytest.fail("must not call the network"))
    assert provider.is_configured() is False
    with pytest.raises(ProviderNotConfigured):
        provider.fetch("XAUUSD", "5M", pd.Timestamp("2026-01-05", tz="UTC"), pd.Timestamp("2026-01-06", tz="UTC"))


def test_provider_builds_request_with_converted_symbol(monkeypatch):
    monkeypatch.setenv("TWELVE_DATA_API_KEY", "test-key")
    seen = {}

    def fake_get(url, params):
        seen.update(params)
        return SAMPLE_PAYLOAD

    TwelveDataProvider(http_get=fake_get).fetch("XAUUSD", "15M", pd.Timestamp("2026-01-05", tz="UTC"), pd.Timestamp("2026-01-06", tz="UTC"))
    assert seen["symbol"] == "XAU/USD" and seen["interval"] == "15min" and seen["timezone"] == "UTC"
