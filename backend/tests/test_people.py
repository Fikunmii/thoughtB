from people import names_in, register_people_routes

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
