from datetime import date

from dates import next_date

TODAY = date(2026, 12, 29)


def test_yearly_dates_roll_forward():
    assert next_date("2019-12-29", "yearly", TODAY) == TODAY
    assert next_date("2019-03-02", "yearly", TODAY) == date(2027, 3, 2)
    assert next_date("2024-02-29", "yearly", date(2027, 1, 1)) == date(2027, 2, 28)


def test_passed_one_off_has_no_next_date():
    assert next_date("2026-12-01", "once", TODAY) is None
    assert next_date("2027-01-01", "once", TODAY) == date(2027, 1, 1)
