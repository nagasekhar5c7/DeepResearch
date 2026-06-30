from tests.conftest import wait_for_status


def test_health(client):
    assert client.get("/health").json() == {"status": "ok"}


def test_create_run_returns_id(client):
    r = client.post("/runs", json={"query": "What is RAG?"})
    assert r.status_code == 201
    body = r.json()
    assert body["status"] == "running"
    assert isinstance(body["id"], str) and body["id"]


def test_empty_query_rejected(client):
    assert client.post("/runs", json={"query": ""}).status_code == 422


def test_max_subagents_bounds(client):
    r = client.post("/runs", json={"query": "x", "controls": {"max_subagents": 99}})
    assert r.status_code == 422


def test_unknown_run_404(client):
    r = client.get("/runs/nope")
    assert r.status_code == 404
    assert r.json()["error"]["code"] == "not_found"


def test_run_completes_and_persists_report(client):
    run_id = client.post("/runs", json={"query": "What is RAG?"}).json()["id"]
    body = wait_for_status(client, run_id)
    assert body["status"] == "done"
    assert body["markdown"] and "What is RAG?" in body["markdown"]
    assert "[1]" in body["markdown"]  # citation marker
    assert body["metrics"]["tokens"] > 0


def test_sources_after_completion(client):
    controls = {"max_subagents": 4}
    run_id = client.post("/runs", json={"query": "q", "controls": controls}).json()[
        "id"
    ]
    wait_for_status(client, run_id)
    r = client.get(f"/runs/{run_id}/sources")
    assert r.status_code == 200
    sources = r.json()["sources"]
    assert len(sources) == 4
    assert sources[0]["idx"] == 1
    assert sources[0]["subagent"] == "sa-1"


def test_history_lists_runs(client):
    id1 = client.post("/runs", json={"query": "a"}).json()["id"]
    wait_for_status(client, id1)
    rows = client.get("/runs").json()
    assert any(r["id"] == id1 and r["status"] == "done" for r in rows)


def test_stream_emits_pipeline_and_done(streaming_client):
    run_id = streaming_client.post("/runs", json={"query": "stream me"}).json()["id"]
    with streaming_client.stream("GET", f"/runs/{run_id}/stream") as resp:
        assert resp.status_code == 200
        assert resp.headers["content-type"].startswith("text/event-stream")
        text = "".join(resp.iter_text())
    assert "event: stage" in text
    assert "event: subagent" in text
    assert "event: done" in text
    # done is terminal: appears once and is the last frame
    assert text.index("event: done") == text.rindex("event: done")
    assert text.rstrip().split("event: ")[-1].startswith("done")


def test_stream_unknown_run_404(client):
    assert client.get("/runs/missing/stream").status_code == 404
