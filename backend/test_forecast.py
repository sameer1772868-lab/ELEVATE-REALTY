import unittest
from datetime import datetime, timezone

from backend.main import calculate_forecast


class ForecastCalculationTests(unittest.TestCase):
    def setUp(self):
        self.now = datetime(2026, 12, 30, tzinfo=timezone.utc)
        self.locality = {
            "name": "Kokapet",
            "g_city": 7.0,
            "locality_3yr_growth": 8.0,
            "s_supply": 0.0,
            "data_points": 1,
            "last_updated": self.now,
            "is_illustrative": True,
        }
        self.drivers = [
            {
                "title": title,
                "project_type": project_type,
                "status": "under_construction",
                "expected_year": 2027,
                "distance_km": 0.5,
                "source_name": "Illustrative test input",
                "verified": False,
                "approved": True,
                "is_illustrative": True,
            }
            for title, project_type in (
                ("Illustrative metro", "metro_station"),
                ("Illustrative IT park", "it_park"),
                ("Illustrative road", "major_road"),
                ("Illustrative airport link", "airport_link"),
            )
        ]

    def test_kokapet_example_matches_the_forecast_inputs(self):
        result = calculate_forecast(
            self.locality,
            self.drivers,
            10_000_000,
            "Apartment",
            5,
            self.now,
        )
        expected = {
            3: (1.19, 1.31, 1.44),
            5: (1.34, 1.57, 1.84),
            7: (1.48, 1.80, 2.19),
            10: (1.71, 2.21, 2.83),
            15: (2.18, 3.10, 4.36),
            20: (2.78, 4.34, 6.71),
        }

        self.assertEqual(result["annual_growth_percent"], 9.5)
        self.assertEqual(result["monthly_rent"], 25_000)
        self.assertEqual(result["total_rent"], 1_500_000)
        scenarios = {scenario["years"]: scenario for scenario in result["scenarios"]}
        for years, values in expected.items():
            actual = scenarios[years]
            for key, expected_value in zip(("value_low", "likely_value", "value_high"), values):
                self.assertAlmostEqual(actual[key] / 10_000_000, expected_value, delta=0.01)

    def test_pending_drivers_do_not_change_growth(self):
        pending = [{**driver, "approved": False} for driver in self.drivers]
        result = calculate_forecast(
            self.locality,
            pending,
            10_000_000,
            "Plot",
            5,
            self.now,
        )

        self.assertEqual(result["u_infra"], 0)
        self.assertEqual(result["annual_growth_percent"], 7.5)
        self.assertEqual(result["rental_yield_percent"], 0)
        self.assertFalse(result["drivers"])

    def test_opened_driver_fades_over_three_years(self):
        locality = {
            **self.locality,
            "g_city": 7.0,
            "locality_3yr_growth": 7.0,
            "data_points": 20,
        }
        driver = {
            "project_type": "metro_station",
            "status": "opened",
            "expected_year": 2026,
            "distance_km": 0.5,
            "source_name": "Official source",
            "verified": True,
            "approved": True,
        }
        result = calculate_forecast(locality, [driver], 10_000_000, "Villa", 3, self.now)

        self.assertEqual(result["annual_growth_percent"], 8.5)
        self.assertAlmostEqual(result["scenarios"][1]["likely_value"], 10_000_000 * 1.085 * 1.0799 * 1.07495, places=2)

    def test_forecast_is_unavailable_without_data_points(self):
        locality = {**self.locality, "data_points": 0}
        result = calculate_forecast(locality, self.drivers, 10_000_000, "Villa", 5, self.now)

        self.assertFalse(result["available"])
        self.assertEqual(result["confidence"], "Low")


if __name__ == "__main__":
    unittest.main()
