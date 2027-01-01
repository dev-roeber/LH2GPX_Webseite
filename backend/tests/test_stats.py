from datetime import date


def test_regions_add_up_over_years():
    from app.stats import regions
    rows = [(date(2024, 1, 1), 8, 53, 5), (date(2025, 1, 1), 8, 53, 7), (date(2025, 1, 1), 11, 48, 9)]
    assert regions(rows) == [[8, 53, 12], [11, 48, 9]]
    assert regions(rows, 1) == [[8, 53, 12]]
