import pytest

from tests.api_helpers import make_client


@pytest.fixture
def client(tmp_path):
    c, _, _ = make_client(tmp_path)
    return c
