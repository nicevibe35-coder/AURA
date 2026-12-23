from fastapi.testclient import TestClient

from app.core.config import Settings, get_settings
from app.main import create_app


def make_client(tmp_path, **overrides):
    settings = Settings(data_dir=str(tmp_path / "data"), auth_mode="demo", environment="development", **overrides)
    app = create_app()
    app.dependency_overrides[get_settings] = lambda: settings
    return TestClient(app, raise_server_exceptions=False), settings, app


