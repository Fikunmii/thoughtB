from selftest import QUESTIONS, hides, suggestions


def test_material_containing_the_answer_is_hidden():
    hidden = hides("I would sleep on it first.")
    assert hidden("Monday: i would  sleep on it first. Then decide.")
    assert not hidden("I planted tomatoes.")
    assert not hides("yes")("yes I did")


def test_suggestions_avoid_used_questions_and_the_departed():
    people = [{"id": "1", "name": "Ada", "status": None}, {"id": "2", "name": "Obi", "status": "passed"}]
    text = " ".join(q["question"] for q in suggestions(people, set()))
    assert "Ada" in text and "Obi" not in text
    assert len(suggestions([], set())) == len(QUESTIONS)
    assert not any(w in q.lower() for _, q in QUESTIONS for w in ("health", "doctor", "money", "loan", "harm"))
