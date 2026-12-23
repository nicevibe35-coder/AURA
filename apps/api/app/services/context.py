"""FastAPI dependency: the caller's private storage space."""
from fastapi import Depends

from app.core.auth import CurrentUser, get_current_user
from app.core.config import Settings, get_settings
from app.repositories.json_store import UserSpace


def get_space(user: CurrentUser = Depends(get_current_user), settings: Settings = Depends(get_settings)) -> UserSpace:
    return UserSpace(settings.data_dir, user.id)
