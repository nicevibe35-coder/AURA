from fastapi import APIRouter, Depends, File, Form, UploadFile

from app.repositories.json_store import UserSpace
from app.schemas.api import Timeframe
from app.services.context import get_space
from app.services.runs import bad_request, not_found
from engine.data.csv_loader import MAX_BYTES, parse_candles_csv
from engine.errors import AuraError, DataValidationError
from engine.markets import MARKETS

router = APIRouter(prefix="/api/data", tags=["market data"])


@router.get("/markets")
def markets():
    return [{"symbol": m.symbol, "name": m.name, "class": m.market_class, "contract_size": m.contract_size, "assumed_spread": m.default_spread,
             "assumed_slippage": m.default_slippage, "assumed_commission_per_lot": m.default_commission_per_lot} for m in MARKETS.values()]


@router.get("/datasets")
def list_datasets(space: UserSpace = Depends(get_space)):
    return [d.to_dict() for d in space.candles.list()]


@router.post("/datasets", status_code=201)
async def upload_dataset(
    file: UploadFile = File(...),
    symbol: str = Form(..., pattern=r"^[A-Za-z0-9]{3,12}$"),
    source_timezone: str = Form("UTC"),
    timestamp_convention: str = Form("open"),
    timeframe: Timeframe | None = Form(None),
    space: UserSpace = Depends(get_space),
):
    symbol = symbol.upper()
    market = MARKETS.get(symbol)
    if market is None:
        raise bad_request(f"Unsupported market '{symbol}'.", supported=list(MARKETS))
    content = await file.read(MAX_BYTES + 1)
    if len(content) > MAX_BYTES:
        raise bad_request(f"File is larger than {MAX_BYTES // (1024 * 1024)} MB.")
    try:
        loaded = parse_candles_csv(content, source_timezone=source_timezone, market_class=market.market_class,
                                   expected_timeframe=timeframe, timestamp_convention=timestamp_convention)
        info = space.candles.save(symbol, loaded.report.timeframe, "csv", loaded.candles, loaded.report)
    except DataValidationError as exc:
        raise bad_request(str(exc), issues=getattr(exc, "issues", [])) from exc
    except AuraError as exc:
        raise bad_request(str(exc)) from exc
    return info.to_dict()


@router.get("/datasets/{symbol}/{timeframe}/{source}")
def dataset_info(symbol: str, timeframe: str, source: str, space: UserSpace = Depends(get_space)):
    try:
        return space.candles.info(symbol, timeframe, source).to_dict()
    except AuraError as exc:
        raise not_found("That dataset") from exc


@router.get("/datasets/{symbol}/{timeframe}/{source}/candles")
def preview_candles(symbol: str, timeframe: str, source: str, limit: int = 200, space: UserSpace = Depends(get_space)):
    if not 1 <= limit <= 2000:
        raise bad_request("limit must be between 1 and 2000.")
    try:
        candles = space.candles.load(symbol, timeframe, source).tail(limit)
    except AuraError as exc:
        raise not_found("That dataset") from exc
    out = candles.copy()
    out["timestamp"] = out["timestamp"].map(lambda t: t.isoformat())
    return out.to_dict(orient="records")


@router.delete("/datasets/{symbol}/{timeframe}/{source}", status_code=204)
def delete_dataset(symbol: str, timeframe: str, source: str, space: UserSpace = Depends(get_space)):
    try:
        space.candles.info(symbol, timeframe, source)
    except AuraError as exc:
        raise not_found("That dataset") from exc
    space.candles.delete(symbol, timeframe, source)
