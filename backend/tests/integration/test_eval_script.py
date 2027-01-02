import api
from eval_fidelity import run


def test_eval_script_runs_with_the_fake_model(tmp_path):
    rows = run(api.driver, api.claude, str(tmp_path / "out.json"))
    assert len(rows) == 40 and {r["style"] for r in rows} == {False, True}
