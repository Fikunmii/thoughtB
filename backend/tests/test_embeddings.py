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
    def fake(texts):
        if "bad" in texts:
            raise ValueError("rejected")
        return [[1.0] for _ in texts]

    monkeypatch.setattr(embeddings, "embed", fake)
    s = Session([{"id": "1", "content": "good", "hash": "a"}, {"id": "2", "content": "bad", "hash": "b"}])
    assert embeddings.index_pending(driver_for(s)) == 1
    assert [r["id"] for r in s.written] == ["1"]


def test_index_data_is_never_returned():
    assert embeddings.public({"id": "1", "embedding": [0.1], "embedding_hash": "a"}) == {"id": "1"}
