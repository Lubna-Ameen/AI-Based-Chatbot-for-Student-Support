"""Validate approved de-identified risk exports. This command does not fit models."""

import argparse
from collections import Counter
from datetime import date
import json
import math
from pathlib import Path
import re


NUMERIC_LIMITS = {
    "cgpa": 4, "lcgpa": 4, "attendance_percent": 100,
    "passed_courses": None, "failed_courses": None,
    "completed_credits": None, "registered_credits": None,
}
CATEGORICAL = ("academic_level", "department", "specialization")
METADATA = {
    "student_group", "feature_date", "outcome_date", "outcome",
    "source_kind", "review", "authorization_ref", "outcome_definition_ref",
}


def load_split(path):
    snapshots = set()
    rows = []
    with path.open(encoding="utf-8-sig") as source:
        for line_number, line in enumerate(source, 1):
            if not line.strip():
                continue
            try:
                row = json.loads(line)
                rows.append(validate_row(row, snapshots))
            except (ValueError, TypeError, KeyError, OverflowError) as error:
                raise ValueError(f"Invalid or ineligible record at line {line_number}.") from error
    if {row["outcome"] for row in rows} != {"at_risk", "not_at_risk"}:
        raise ValueError("Each split needs both reviewed outcome labels.")
    return rows


def validate_row(row, snapshots):
    if not isinstance(row, dict) or row.keys() - METADATA - NUMERIC_LIMITS.keys() - set(CATEGORICAL):
        raise ValueError("Unexpected fields.")
    if row["source_kind"] != "verified_academic_record" or row["review"] != "approved_deidentified":
        raise ValueError("Missing verified source and review declarations.")
    for field in ("student_group", "authorization_ref", "outcome_definition_ref"):
        if not re.fullmatch(r"[A-Za-z0-9_-]{1,80}", row[field]):
            raise ValueError("Expected opaque reference.")
    for field in ("feature_date", "outcome_date"):
        if not re.fullmatch(r"\d{4}-\d{2}-\d{2}", row[field]):
            raise ValueError("Expected ISO calendar date.")
    if date.fromisoformat(row["feature_date"]) >= date.fromisoformat(row["outcome_date"]):
        raise ValueError("Features must precede the outcome.")
    if row["outcome"] not in ("at_risk", "not_at_risk"):
        raise ValueError("Unrecognized outcome.")

    features = {field: row.get(field) for field in (*NUMERIC_LIMITS, *CATEGORICAL)}
    if all(value is None for value in features.values()):
        raise ValueError("No usable feature values.")
    for field, maximum in NUMERIC_LIMITS.items():
        value = features[field]
        if value is not None and (
            type(value) not in (int, float) or not math.isfinite(value)
            or value < 0 or (maximum is not None and value > maximum)
            or (field.endswith("_courses") and int(value) != value)
        ):
            raise ValueError("Invalid numeric feature.")
    for field in CATEGORICAL:
        value = features[field]
        if value is not None and (
            not isinstance(value, str) or not value.strip() or len(value) > 100 or "@" in value
        ):
            raise ValueError("Invalid categorical feature.")
        if value is not None:
            features[field] = value.strip()
    identity = (row["student_group"], row["feature_date"])
    if identity in snapshots:
        raise ValueError("Repeated student snapshot.")
    snapshots.add(identity)
    return {**{key: row[key] for key in METADATA}, "features": features}


def groups(rows):
    return {row["student_group"] for row in rows}


def validate_splits(train_path, evaluation_path):
    train, evaluation = load_split(train_path), load_split(evaluation_path)
    if groups(train) & groups(evaluation):
        raise ValueError("Student groups overlap across splits.")
    if max(row["outcome_date"] for row in train) >= min(row["feature_date"] for row in evaluation):
        raise ValueError("Training outcomes must precede the evaluation feature window.")
    if len({row["outcome_definition_ref"] for row in train + evaluation}) != 1:
        raise ValueError("Use one approved outcome definition across both splits.")
    return {
        name: {
            "rows": len(rows),
            "student_groups": len(groups(rows)),
            "outcomes": dict(Counter(row["outcome"] for row in rows)),
            "observed_features": {
                field: sum(row["features"][field] is not None for row in rows)
                for field in (*NUMERIC_LIMITS, *CATEGORICAL)
            },
        }
        for name, rows in (("training", train), ("evaluation", evaluation))
    }


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--train", type=Path, required=True)
    parser.add_argument("--evaluation", type=Path, required=True)
    args = parser.parse_args()
    try:
        print(json.dumps(validate_splits(args.train, args.evaluation), indent=2))
    except FileNotFoundError:
        parser.exit(2, "Risk validation blocked: an approved input file is missing.\n")
    except (OSError, ValueError) as error:
        parser.exit(2, f"Risk validation blocked: {error}\n")
