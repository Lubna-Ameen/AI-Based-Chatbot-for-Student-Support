import json
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest

from risk_preflight import validate_row, validate_splits


def fixture(group="train-a", **changes):
    return {
        "student_group": group, "feature_date": "2024-01-01", "outcome_date": "2024-06-01",
        "outcome": "at_risk", "source_kind": "verified_academic_record",
        "review": "approved_deidentified", "authorization_ref": "test-auth",
        "outcome_definition_ref": "test-outcome", "cgpa": 2.4, **changes,
    }


class RiskPreflightTest(unittest.TestCase):
    def validate(self, **evaluation_changes):
        with TemporaryDirectory() as temporary:
            train = Path(temporary) / "train.jsonl"
            evaluation = Path(temporary) / "evaluation.jsonl"
            train.write_text("\n".join(map(json.dumps, [
                fixture(), fixture("train-b", outcome="not_at_risk"),
            ])), encoding="utf-8")
            later = {"feature_date": "2025-01-01", "outcome_date": "2025-06-01"}
            evaluation.write_text("\n".join(map(json.dumps, [
                fixture("eval-a", **{**later, **evaluation_changes}),
                fixture("eval-b", outcome="not_at_risk", **later),
            ])), encoding="utf-8")
            return validate_splits(train, evaluation)

    def test_reports_only_aggregate_counts_and_separates_features(self):
        result = self.validate()
        self.assertEqual(result["training"]["rows"], 2)
        self.assertEqual(result["evaluation"]["observed_features"]["attendance_percent"], 0)
        self.assertNotIn("outcome", validate_row(fixture(), set())["features"])

    def test_rejects_group_and_time_leakage(self):
        with self.assertRaisesRegex(ValueError, "overlap"):
            self.validate(student_group="train-a")
        with self.assertRaisesRegex(ValueError, "feature window"):
            self.validate(feature_date="2024-04-01")

    def test_rejects_demo_invalid_values_and_future_fields(self):
        for changes in (
            {"source_kind": "demo"}, {"attendance_percent": 120}, {"cgpa": float("nan")},
            {"cgpa": None}, {"cgpa": True}, {"failed_courses": 1.5}, {"future_cgpa": 3.0},
        ):
            with self.subTest(changes=changes), self.assertRaises(ValueError):
                validate_row(fixture(**changes), set())
