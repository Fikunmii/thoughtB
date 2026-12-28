import pytest

from boundaries import breaks, mentioned


class Claude:
    def __init__(self, reply):
        self.reply, self.messages = reply, self

    def create(self, **_):
        if isinstance(self.reply, Exception):
            raise self.reply
        return type("R", (), {"content": [type("B", (), {"text": self.reply})()]})()


@pytest.mark.parametrize("reply,held", [
    ('{"breaks": false}', False), ('{"breaks": true}', True),
    ("no idea", True), ('{"breaks": "false"}', True), (RuntimeError("no credit"), True)])
def test_text_is_held_unless_clearly_allowed(reply, held):
    assert breaks(Claude(reply), "m", ["Ada: never compare her"], "q", "draft") is held


def test_nothing_to_check_without_boundaries():
    assert breaks(Claude(RuntimeError()), "m", [], "q", "draft") is False


def test_a_role_counts_as_naming_someone():
    ada = {"name": "Ada", "aliases": [], "role": "Girlfriend"}
    assert mentioned("my girlfriend is upset", [ada]) == [ada]
    assert mentioned("my brother is upset", [ada]) == []
