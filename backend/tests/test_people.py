from people import names_in

ADA = {"name": "Ada", "aliases": ["Addy"]}


def test_names_match_whole_words_only():
    assert names_in("Ada lost her job", [ADA]) == [ADA]
    assert names_in("I called ADDY.", [ADA]) == [ADA]
    assert names_in("Adaeze came over", [ADA]) == []
