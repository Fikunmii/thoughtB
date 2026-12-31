import pytest

import people
from people import clean_when, names_in, register_people_routes

ADA = {"name": "Ada", "aliases": ["Addy"]}


def test_names_match_whole_words_only():
    assert names_in("Ada lost her job", [ADA]) == [ADA]
    assert names_in("I called ADDY.", [ADA]) == [ADA]
    assert names_in("Adaeze came over", [ADA]) == []


def test_every_people_route_is_registered():
    from fastapi import FastAPI

    app = FastAPI()
    register_people_routes(app, None, None)
    found = {(method, route.path) for route in app.routes for method in getattr(route, "methods", [])}
    for method, path in (("GET", ""), ("POST", ""), ("GET", "/{person_id}"), ("PUT", "/{person_id}"),
                         ("POST", "/{person_id}/merge"), ("POST", "/{person_id}/facts"),
                         ("PUT", "/{person_id}/facts/{fact_id}"), ("DELETE", "/{person_id}/facts/{fact_id}"),
                         ("DELETE", "/{person_id}/profile"), ("POST", "/{person_id}/suggest")):
        assert (method, "/people" + path) in found


@pytest.mark.parametrize("value", ["", "2024", "2024-03", "2024-03-15"])
def test_partial_dates_are_accepted(value):
    assert clean_when(value) == value


@pytest.mark.parametrize("value", ["March 2024", "2024-13", "2999", "24"])
def test_bad_or_future_dates_are_refused(value):
    with pytest.raises(ValueError):
        clean_when(value)


def test_words_for_later_routes_exist():
    from fastapi import FastAPI

    from later import register_later_routes

    app = FastAPI()
    register_later_routes(app, None)
    found = {(method, route.path) for route in app.routes for method in getattr(route, "methods", [])}
    base = "/people/{person_id}/later"
    for method, path in (("GET", base), ("POST", base), ("PUT", base + "/{message_id}"),
                         ("DELETE", base + "/{message_id}")):
        assert (method, path) in found


def test_chat_notes_use_only_confirmed_lines(monkeypatch):
    monkeypatch.setattr(people, "all_people", lambda *_: [
        {**ADA, "id": "a", "role": "Friend", "closeness": "", "status": "current"}])
    monkeypatch.setattr(people, "list_facts", lambda *_: [
        {"field": "tone", "text": "You tease her.", "status": "confirmed", "happened_on": ""},
        {"field": "mixed", "text": "Guess.", "status": "unreviewed", "happened_on": ""}])
    notes = people.relationship_notes(None, "u", "How is Addy?")
    assert "You tease her." in notes and "Guess." not in notes
    assert people.relationship_notes(None, "u", "How is work?") == ""


def test_a_date_shows_only_what_was_held_by_then():
    days = [{"date": "2026-03-01", "held": ["new"]}, {"date": "2026-01-01", "held": ["old"]}]
    assert people.held_on(days, "2026-02-15") == ["old"]
    assert people.held_on(days, "2026-03-01") == ["new"]
    assert people.held_on(days, "2025-12-31") == []
