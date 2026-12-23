from fastapi import APIRouter, Depends

from app.repositories.json_store import UserSpace, new_id, now_iso
from app.schemas.api import StrategyIn, StrategyPatch
from app.services.context import get_space
from app.services.runs import bad_request, not_found
from engine.errors import AuraError
from engine.markets import get_market
from engine.strategies import StructureConfig

router = APIRouter(prefix="/api/strategies", tags=["strategies"])


def _validated_config(config: dict) -> dict:
    try:
        return StructureConfig.from_dict(config).to_dict()
    except AuraError as exc:
        raise bad_request(str(exc)) from exc


@router.get("/defaults")
def defaults():
    return StructureConfig().to_dict()


@router.get("")
def list_strategies(space: UserSpace = Depends(get_space)):
    return space.collection("strategies").list()


@router.post("", status_code=201)
def create_strategy(body: StrategyIn, space: UserSpace = Depends(get_space)):
    try:
        market = get_market(body.market)
    except AuraError as exc:
        raise bad_request(str(exc)) from exc
    record = {"id": new_id(), "name": body.name.strip(), "description": body.description, "market": market.symbol, "status": body.status,
              "strategy_type": "structure_sweep", "config": _validated_config(body.config), "version": 1, "created_at": now_iso(), "updated_at": now_iso()}
    return space.collection("strategies").put(record)


@router.get("/{strategy_id}")
def get_strategy(strategy_id: str, space: UserSpace = Depends(get_space)):
    record = space.collection("strategies").get(strategy_id)
    if not record:
        raise not_found("Strategy")
    return record


@router.patch("/{strategy_id}")
def update_strategy(strategy_id: str, body: StrategyPatch, space: UserSpace = Depends(get_space)):
    col = space.collection("strategies")
    record = col.get(strategy_id)
    if not record:
        raise not_found("Strategy")
    changes = body.model_dump(exclude_none=True)
    if "config" in changes:
        changes["config"] = _validated_config(changes["config"])
        record["version"] += 1          # saved backtests keep the config they ran with, so old results stay reproducible
    record.update(changes, updated_at=now_iso())
    return col.put(record)


@router.delete("/{strategy_id}", status_code=204)
def delete_strategy(strategy_id: str, space: UserSpace = Depends(get_space)):
    if not space.collection("strategies").delete(strategy_id):
        raise not_found("Strategy")
