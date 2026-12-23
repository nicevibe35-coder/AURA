from fastapi import APIRouter, Depends

from app.repositories.json_store import UserSpace, new_id, now_iso
from app.schemas.api import WatchlistIn
from app.services.context import get_space
from app.services.runs import bad_request, not_found
from engine.markets import MARKETS

router = APIRouter(prefix="/api/watchlists", tags=["watchlists"])


def _clean(symbols: list[str]) -> list[str]:
    cleaned = list(dict.fromkeys(s.upper() for s in symbols))
    unknown = [s for s in cleaned if s not in MARKETS]
    if unknown:
        raise bad_request("Unsupported market(s): " + ", ".join(unknown), supported=list(MARKETS))
    return cleaned


@router.get("")
def list_watchlists(space: UserSpace = Depends(get_space)):
    return space.collection("watchlists").list()


@router.post("", status_code=201)
def create_watchlist(body: WatchlistIn, space: UserSpace = Depends(get_space)):
    return space.collection("watchlists").put({"id": new_id(), "name": body.name.strip(), "symbols": _clean(body.symbols), "created_at": now_iso()})


@router.put("/{watchlist_id}")
def replace_watchlist(watchlist_id: str, body: WatchlistIn, space: UserSpace = Depends(get_space)):
    col = space.collection("watchlists")
    record = col.get(watchlist_id)
    if not record:
        raise not_found("Watchlist")
    record.update(name=body.name.strip(), symbols=_clean(body.symbols))
    return col.put(record)


@router.delete("/{watchlist_id}", status_code=204)
def delete_watchlist(watchlist_id: str, space: UserSpace = Depends(get_space)):
    if not space.collection("watchlists").delete(watchlist_id):
        raise not_found("Watchlist")
