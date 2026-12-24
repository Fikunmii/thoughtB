from evidence import (content_hash, date_from_filename, insert_entry, parse_date,
                      split_dated_sections, split_long_text)


def test_parse_date_never_guesses():
    assert parse_date("2021-03-12").startswith("2021-03-12")
    assert parse_date("12th March, 2021").startswith("2021-03-12")
    assert parse_date("") is None
    assert parse_date("last Tuesday") is None
    assert parse_date("2999-01-01") is None


def test_filename_date():
    assert date_from_filename("journal-2020_01_05.md").startswith("2020-01-05")
    assert date_from_filename("notes.md") is None


def test_dated_headings_split_and_keep_text():
    out = split_dated_sections("intro\n## 2020-01-05\nfirst\nMarch 3, 2021\nsecond")
    assert [(d and d[:10], t) for d, t in out] == [
        (None, "intro"), ("2020-01-05", "first"), ("2021-03-03", "second")]


def test_date_inside_a_sentence_is_not_a_heading():
    text = "I met her on 12 March 2021 and left"
    assert split_dated_sections(text) == [(None, text)]


def test_long_text_without_blank_lines_is_bounded():
    chunks = split_long_text("word " * 2500, max_words=800)
    assert all(len(c.split()) <= 800 for c in chunks)
    assert sum(len(c.split()) for c in chunks) == 2500


def test_hash_ignores_spacing_and_case():
    assert content_hash("A  b\nc") == content_hash("a b c")


class FakeSession:
    def __init__(self, existing):
        self.existing, self.params = existing, None

    def __enter__(self):
        return self

    def __exit__(self, *a):
        return False

    def run(self, query, **params):
        if "RETURN e.id" in query:
            return type("R", (), {"single": lambda _: self.existing})()
        self.params = params


def driver_for(session):
    return type("D", (), {"session": lambda _: session})()


def test_duplicate_is_not_written():
    s = FakeSession({"id": "old"})
    assert insert_entry(driver_for(s), "u", "text", "x", dedupe=True) == ("old", False)
    assert s.params is None


def test_unknown_date_and_bad_authorship_are_conservative():
    s = FakeSession(None)
    insert_entry(driver_for(s), "u", "text", "file_import_pdf", authorship="nonsense")
    assert s.params["date_source"] == "unknown"
    assert s.params["authorship"] == "mixed"
