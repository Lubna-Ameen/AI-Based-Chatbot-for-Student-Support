"""Offline inference contract. Read a question from UTF-8 stdin and emit JSON."""

import argparse
import json
from pathlib import Path
import sys

from text_processing import normalize, words


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--model", type=Path, required=True, help="Trusted local training artifact")
    parser.add_argument("--confidence", action="store_true")
    args = parser.parse_args()
    try:
        question = json.loads(sys.stdin.buffer.read().decode("utf-8"))["question"]
        if not isinstance(question, str) or len(question) > 4000:
            raise ValueError("question must contain text and be at most 4000 characters")
        if not words(normalize(question)):
            if not args.confidence:
                raise ValueError("question must contain text and be at most 4000 characters")
            print(json.dumps({"intent": None, "confidence": None}))
            return
        import joblib

        model = joblib.load(args.model)
        # All-zero features carry no lexical evidence about the question.
        features = model.named_steps["features"].transform([question])
        classifier = model.named_steps["intent"]
        label = str(classifier.predict(features)[0]) if features.nnz else None
        result = {"intent": label}
        if args.confidence:
            result["confidence"] = None
            if label is not None and hasattr(classifier, "predict_proba"):
                index = list(classifier.classes_).index(label)
                result["confidence"] = float(classifier.predict_proba(features)[0, index])
        print(json.dumps(result, allow_nan=False))
    except (KeyError, TypeError, ValueError, OSError, ImportError) as exc:
        parser.exit(2, f"Inference stopped: {exc}\n")


if __name__ == "__main__":
    main()
