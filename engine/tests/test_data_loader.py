import pandas as pd
import pytest

from engine.data.csv_loader import parse_candles_csv
from engine.errors import DataValidationError
from engine.tests.helpers import make_candles, to_csv


def test_loads_a_clean_file_and_detects_timeframe():
    result = parse_candles_csv(to_csv(make_candles(periods=50)), market_class="Metals")
    assert result.report.timeframe == "5M"
    assert result.report.rows_valid == 50 and result.report.rows_rejected == 0
    assert str(result.candles["timestamp"].dt.tz) == "UTC"
    assert result.report.unexpected_gaps == 0


def test_metatrader_style_separate_date_and_time_columns():
    text = "<DATE>;<TIME>;<OPEN>;<HIGH>;<LOW>;<CLOSE>;<TICKVOL>\n" + "\n".join(f"2026.01.05;{h:02d}:{m:02d};100,5;101,0;99,5;100,8;7" for h in range(2) for m in range(0, 60, 15))
    result = parse_candles_csv(text, market_class="Metals")
    assert result.report.timeframe == "15M"
    assert result.candles["open"].iloc[0] == pytest.approx(100.5)       # decimal comma read correctly
    assert result.candles["timestamp"].iloc[1] == pd.Timestamp("2026-01-05 00:15", tz="UTC")


def test_missing_required_column_gives_clear_error():
    with pytest.raises(DataValidationError, match="Missing required column"):
        parse_candles_csv("time,open,high,low\n2026-01-05 00:00,1,2,0.5\n")


def test_empty_and_header_only_files_are_rejected():
    with pytest.raises(DataValidationError):
        parse_candles_csv("")
    with pytest.raises(DataValidationError, match="no data rows"):
        parse_candles_csv("time,open,high,low,close\n")


def test_non_utf8_file_is_rejected():
    with pytest.raises(DataValidationError, match="UTF-8"):
        parse_candles_csv(b"time,open\n\xff\xfe\x00bad")


def test_ambiguous_day_month_dates_are_refused_not_guessed():
    text = "time,open,high,low,close\n" + "\n".join(f"03/04/2026 10:{m:02d},1,2,0.5,1.5" for m in range(0, 30, 5))
    with pytest.raises(DataValidationError, match="ambiguous"):
        parse_candles_csv(text)


def test_local_timezone_is_converted_to_utc_with_daylight_saving():
    # New York is UTC-5 in January and UTC-4 in July. 09:00 local must become 14:00 and 13:00 UTC.
    winter = parse_candles_csv("time,open,high,low,close\n" + "\n".join(f"2026-01-05 09:{m:02d}:00,1,2,0.5,1.5" for m in range(0, 30, 5)), source_timezone="America/New_York")
    summer = parse_candles_csv("time,open,high,low,close\n" + "\n".join(f"2026-07-06 09:{m:02d}:00,1,2,0.5,1.5" for m in range(0, 30, 5)), source_timezone="America/New_York")
    assert winter.candles["timestamp"].iloc[0] == pd.Timestamp("2026-01-05 14:00", tz="UTC")
    assert summer.candles["timestamp"].iloc[0] == pd.Timestamp("2026-07-06 13:00", tz="UTC")


def test_nonexistent_local_time_is_rejected_not_guessed():
    # 2026-03-08 02:30 does not exist in New York (clocks jump 02:00 -> 03:00).
    rows = ["2026-03-08 01:50:00", "2026-03-08 02:30:00", "2026-03-08 03:00:00", "2026-03-08 03:05:00"]
    text = "time,open,high,low,close\n" + "\n".join(f"{t},1,2,0.5,1.5" for t in rows)
    result = parse_candles_csv(text, source_timezone="America/New_York", max_invalid_fraction=0.5, expected_timeframe="5M")
    assert result.report.rejected_reasons["ambiguous_or_nonexistent_local_time"] == 1
    assert len(result.candles) == 3


def test_explicit_offsets_are_respected_and_mixing_is_refused():
    text = "time,open,high,low,close\n" + "\n".join(f"2026-01-05T10:{m:02d}:00+02:00,1,2,0.5,1.5" for m in range(0, 30, 5))
    assert parse_candles_csv(text).candles["timestamp"].iloc[0] == pd.Timestamp("2026-01-05 08:00", tz="UTC")
    mixed = text + "\n2026-01-05 11:00:00,1,2,0.5,1.5"
    with pytest.raises(DataValidationError, match="mix"):
        parse_candles_csv(mixed)


def test_unknown_timezone_name_is_rejected():
    with pytest.raises(DataValidationError, match="Unknown time zone"):
        parse_candles_csv(to_csv(make_candles(periods=10)), source_timezone="Mars/Olympus")


def test_bad_rows_are_rejected_and_counted_not_repaired():
    candles = make_candles(periods=300)
    text = to_csv(candles).splitlines()
    text[10] = "2026-01-05 00:50:00,abc,101,99,100"       # not a number
    text[20] = "2026-01-05 01:40:00,100,99,98,100"          # high below open/close
    text[30] = "2026-01-05 02:30:00,-5,101,99,100"          # negative price
    result = parse_candles_csv("\n".join(text), max_invalid_fraction=0.02)
    assert result.report.rows_rejected == 3
    assert result.report.rejected_reasons == {"bad_number": 1, "ohlc_inconsistent": 1, "non_positive_price": 1}
    assert len(result.candles) == 297


def test_too_many_invalid_rows_fails_the_whole_file():
    text = to_csv(make_candles(periods=100)).splitlines()
    for i in range(1, 20):
        text[i] = f"2026-01-05 00:{i:02d}:00,x,y,z,w"
    with pytest.raises(DataValidationError, match="above the"):
        parse_candles_csv("\n".join(text))


def test_identical_duplicates_removed_and_conflicting_keep_first():
    candles = make_candles(periods=60)
    lines = to_csv(candles).splitlines()
    lines.append(lines[5])                                                         # identical duplicate
    lines.append(lines[6].rsplit(",", 5)[0] + ",500,501,499,500,1")              # same time, different values
    result = parse_candles_csv("\n".join(lines))
    assert result.report.duplicates_removed == 1
    assert result.report.conflicting_duplicates == 1
    assert len(result.candles) == 60
    assert result.candles["open"].iloc[5] == 100.0 and result.candles["open"].iloc[6] == 100.0   # first kept, 500 discarded


def test_unsorted_rows_are_sorted_and_flagged():
    lines = to_csv(make_candles(periods=40)).splitlines()
    shuffled = [lines[0], *reversed(lines[1:])]
    result = parse_candles_csv("\n".join(shuffled))
    assert result.report.was_unsorted
    assert result.candles["timestamp"].is_monotonic_increasing


def test_gaps_are_detected_with_missing_bar_counts():
    candles = make_candles(periods=100)
    broken = pd.concat([candles.iloc[:40], candles.iloc[45:]])          # 5 candles removed mid-day
    result = parse_candles_csv(to_csv(broken), market_class="Forex")
    assert result.report.unexpected_gaps == 1
    assert result.report.missing_bars == 5
    assert result.report.gaps[0].missing_bars == 5


def test_weekend_closure_is_expected_for_forex_but_a_gap_for_crypto():
    friday = make_candles("2026-01-09 20:00", periods=4, timeframe="1H")         # Fri 20:00 -> 23:00, then closed
    monday = make_candles("2026-01-12 00:00", periods=12, timeframe="1H")
    both = pd.concat([friday, monday])
    forex = parse_candles_csv(to_csv(both), market_class="Forex", expected_timeframe="1H")
    crypto = parse_candles_csv(to_csv(both), market_class="Crypto", expected_timeframe="1H")
    assert forex.report.expected_closures == 1 and forex.report.unexpected_gaps == 0
    assert crypto.report.unexpected_gaps == 1


def test_gap_that_ends_before_the_weekend_is_not_hidden():
    day = make_candles("2026-01-07 00:00", periods=24, timeframe="1H")
    later = make_candles("2026-01-08 06:00", periods=10, timeframe="1H")        # missing Thursday 00:00-06:00 only
    result = parse_candles_csv(to_csv(pd.concat([day, later])), market_class="Forex", expected_timeframe="1H")
    assert result.report.unexpected_gaps == 1 and result.report.missing_bars == 6


def test_expected_timeframe_mismatch_is_an_error():
    with pytest.raises(DataValidationError, match="spaced like 5M"):
        parse_candles_csv(to_csv(make_candles(periods=40)), expected_timeframe="15M")


def test_unsupported_spacing_is_an_error():
    ts = pd.date_range("2026-01-05", periods=20, freq="7min", tz="UTC")
    text = "time,open,high,low,close\n" + "\n".join(f"{t:%Y-%m-%d %H:%M:%S},1,2,0.5,1.5" for t in ts)
    with pytest.raises(DataValidationError, match="not a supported timeframe"):
        parse_candles_csv(text)


def test_close_time_timestamps_are_shifted_back_to_open_times():
    result = parse_candles_csv(to_csv(make_candles("2026-01-05 00:05", periods=20)), timestamp_convention="close")
    assert result.candles["timestamp"].iloc[0] == pd.Timestamp("2026-01-05 00:00", tz="UTC")


def test_missing_volume_column_is_flagged():
    text = to_csv(make_candles(periods=30)).replace(",volume", "").splitlines()
    text = [text[0]] + [row.rsplit(",", 1)[0] for row in text[1:]]
    result = parse_candles_csv("\n".join(text))
    assert result.report.has_volume is False
    assert any("No volume" in w for w in result.report.warnings)


def test_row_limit_is_enforced():
    with pytest.raises(DataValidationError, match="limit"):
        parse_candles_csv(to_csv(make_candles(periods=50)), max_rows=10)
