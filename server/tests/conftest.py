import pytest
from fastapi.testclient import TestClient

from app.config import Settings
from app.main import create_app


@pytest.fixture
def settings(tmp_path):
    s = Settings()
    s.db_path = tmp_path / "test.db"
    s.stub_step_delay = 0.0  # no artificial latency in tests
    return s


@pytest.fixture
def client(settings):
    app = create_app(settings=settings)
    with TestClient(app) as c:
        yield c


@pytest.fixture
def streaming_client(tmp_path):
    s = Settings()
    s.db_path = tmp_path / "test.db"
    s.stub_step_delay = 0.02  # non-zero so subscriber connects while run is active
    app = create_app(settings=s)
    with TestClient(app) as c:
        yield c


def wait_for_status(client, run_id, target="done", attempts=100):
    """Poll the run until it reaches target status; each GET drives the loop."""
    for _ in range(attempts):
        body = client.get(f"/runs/{run_id}").json()
        if body["status"] == target:
            return body
    raise AssertionError(f"run {run_id} never reached {target}; last={body}")
