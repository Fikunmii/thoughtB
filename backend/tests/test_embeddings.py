import embeddings


class Session:
    def __init__(self, rows):
        self.rows, self.written = rows, None

    def __enter__(self):
        return self

    def __exit__(self, *a):
        return False

    def run(self, query, **params):
        if "UNWIND" in query:
            self.written = params["rows"]
        return type("R", (), {"data": lambda _: self.rows})()


def driver_for(session):
    return type("D", (), {"session": lambda _: session})()


def test_one_bad_entry_does_not_block_the_rest(monkeypatch):
    def fake(texts, task=None):
        if "bad" in texts:
            raise ValueError("rejected")
        return [[1.0] for _ in texts]

    monkeypatch.setattr(embeddings, "embed", fake)
    s = Session([{"id": "1", "content": "good", "hash": "a"}, {"id": "2", "content": "bad", "hash": "b"}])
    assert embeddings.index_pending(driver_for(s)) == 1
    assert [r["id"] for r in s.written] == ["1"]


def test_index_data_is_never_returned():
    assert embeddings.public({"id": "1", "embedding": [0.1], "embedding_hash": "a"}) == {"id": "1"}


def test_gemini_request_and_response(monkeypatch):
    sent = {}

    class Response:
        def raise_for_status(self):
            pass

        def json(self):
            return {"embeddings": [{"values": [0.0] * 1536}]}

    def post(url, **kwargs):
        sent.update(kwargs, url=url)
        return Response()

    monkeypatch.setattr(embeddings.requests, "post", post)
    assert len(embeddings.embed(["hi"], "RETRIEVAL_QUERY")[0]) == 1536
    request = sent["json"]["requests"][0]
    assert request["outputDimensionality"] == 1536 and request["taskType"] == "RETRIEVAL_QUERY"
    assert "gemini-embedding-001:batchEmbedContents" in sent["url"]


def test_one_request_stays_small():
    rows = [{"content": "x" * 7000} for _ in range(5)]
    assert len(embeddings._fit(rows)) == 2
    assert len(embeddings._fit([{"content": "x" * 90000}])) == 1
