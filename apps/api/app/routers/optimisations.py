import logging

from fastapi import APIRouter, Depends

from app.repositories.json_store import UserSpace, new_id, now_iso
from app.schemas.api import OptimiseIn
from app.services.context import get_space
from app.services.runs import bad_request, build_strategy, engine_config, load_candles, not_found, parse_time
from engine.errors import AuraError
from engine.optimise import grid_search

logger = logging.getLogger("aura.optimise")
router = APIRouter(prefix="/api/optimisations", tags=["optimisation"])


@router.post("", status_code=201)
def create_optimisation(body: OptimiseIn, space: UserSpace = Depends(get_space)):
    strategy = space.collection("strategies").get(body.strategy_id)
    if not strategy:
        raise not_found("Strategy")
    build_strategy(strategy, body.dataset.timeframe)
    candles = load_candles(space, body.dataset, parse_time(body.start, "start"), parse_time(body.end, "end"))
    try:
        result = grid_search(candles, body.dataset.timeframe, body.dataset.symbol, strategy["config"], body.grid, engine_config(body.settings),
                             objective=body.objective, train_fraction=body.train_fraction, min_trades=body.min_trades)
    except AuraError as exc:
        raise bad_request(str(exc)) from exc
    record = {"id": new_id(), "created_at": now_iso(), "strategy_id": strategy["id"], "strategy_name": strategy["name"], "dataset": body.dataset.model_dump(),
              "grid": body.grid, "status": "completed", "result": result}
    return space.collection("optimisations").put(record)


@router.get("")
def list_optimisations(space: UserSpace = Depends(get_space)):
    return [{k: v for k, v in r.items() if k != "result"} | {"best": r["result"]["best"], "warnings": r["result"]["warnings"]} for r in space.collection("optimisations").list()]


@router.get("/{optimisation_id}")
def get_optimisation(optimisation_id: str, space: UserSpace = Depends(get_space)):
    record = space.collection("optimisations").get(optimisation_id)
    if not record:
        raise not_found("Optimisation")
    return record


@router.delete("/{optimisation_id}", status_code=204)
def delete_optimisation(optimisation_id: str, space: UserSpace = Depends(get_space)):
    if not space.collection("optimisations").delete(optimisation_id):
        raise not_found("Optimisation")
