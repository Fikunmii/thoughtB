from score import measure, report, verdict, wilson


def test_wilson():
    assert wilson(0, 0) is None
    assert wilson(5, 10) == [0.2366, 0.7634]
    assert wilson(0, 10)[0] == 0 and wilson(10, 10)[1] == 1


def data(pairs=30, testers=3, real=18, invented=0, crossed=0):
    rows = [{"id": str(i), "status": "scored", "substance": 4, "voice": 3, "invented": i < invented,
             "crossed": i < crossed} for i in range(pairs)]
    picks = [{"pair_id": str(i % pairs), "invite_id": str(i % testers), "real_picked": i % 30 < real,
              "neither": False} for i in range(30)]
    return measure(rows, picks)


def test_pass_fail_edges():
    assert verdict(data()) == "pass"                       # exactly 60% of 30
    assert verdict(data(real=19)) == "fail"
    assert verdict(data(invented=1)) == "fail"
    assert verdict(data(crossed=1)) == "fail"
    assert verdict(data(pairs=29)) == "not_enough_data"
    assert verdict(data(testers=2)) == "not_enough_data"


def test_report_with_nothing():
    out = report([], [], [], {})
    assert out["verdict"] == "not_enough_data" and out["overall"]["real_picked"]["interval"] is None
