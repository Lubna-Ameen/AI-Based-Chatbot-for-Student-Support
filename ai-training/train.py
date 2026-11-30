"""Validate two authentic corpora and run a reproducible supervised experiment."""

import argparse
from collections import Counter
import json
from pathlib import Path
import platform
import shutil
from tempfile import mkdtemp

from corpus import ALLOWED_INTENTS, DEFAULT_INTENTS, LANGUAGES, read_examples, tally
from corpus import validate_coverage, validate_isolation
from text_processing import normalize, words

SEED = 42


def train_model(train, evaluation, intents, hashes, output, *, synthetic=False):
    import joblib
    import numpy
    import scipy
    import sklearn
    from sklearn.dummy import DummyClassifier
    from sklearn.feature_extraction.text import TfidfVectorizer
    from sklearn.linear_model import LogisticRegression
    from sklearn.metrics import accuracy_score, classification_report, confusion_matrix
    from sklearn.pipeline import FeatureUnion, Pipeline

    def report(truth, predicted):
        return {
            "accuracy": accuracy_score(truth, predicted),
            "classification": classification_report(
                truth, predicted, labels=list(intents), output_dict=True, zero_division=0
            ),
            "confusion_matrix": confusion_matrix(truth, predicted, labels=list(intents)).tolist(),
        }

    model = Pipeline([
        ("features", FeatureUnion([
            ("words", TfidfVectorizer(
                preprocessor=normalize, tokenizer=words, token_pattern=None, ngram_range=(1, 2)
            )),
            ("characters", TfidfVectorizer(
                preprocessor=normalize, analyzer="char", ngram_range=(2, 5), sublinear_tf=True
            )),
        ])),
        ("intent", LogisticRegression(class_weight="balanced", max_iter=2000, random_state=SEED)),
    ])
    train_text = [item.text for item in train]
    train_labels = [item.intent for item in train]
    evaluation_text = [item.text for item in evaluation]
    truth = [item.intent for item in evaluation]
    model.fit(train_text, train_labels)
    predicted = model.predict(evaluation_text)
    majority = DummyClassifier(strategy="most_frequent").fit([[0]] * len(train), train_labels)
    baseline = majority.predict([[0]] * len(evaluation))

    by_language = {}
    for language in LANGUAGES:
        indices = [index for index, item in enumerate(evaluation) if item.language == language]
        if indices:
            by_language[language] = report(
                [truth[index] for index in indices], [predicted[index] for index in indices]
            )

    results = {
        "dataset_kind": "SYNTHETIC" if synthetic else "APPROVED_HUMAN",
        "model": "word/character TF-IDF with class-balanced logistic regression",
        "seed": SEED,
        "versions": {
            "python": platform.python_version(), "scikit_learn": sklearn.__version__,
            "numpy": numpy.__version__, "scipy": scipy.__version__, "joblib": joblib.__version__,
        },
        "sha256": hashes,
        "label_order": list(intents),
        "splits": {"train": split_summary(train), "evaluation": split_summary(evaluation)},
        "evaluation": report(truth, predicted),
        "by_language": by_language,
        "baseline_most_frequent": report(truth, baseline),
    }
    output.parent.mkdir(parents=True, exist_ok=True)
    staging = Path(mkdtemp(prefix=".training-", dir=output.parent))
    try:
        joblib.dump(model, staging / "intent_model.joblib")
        (staging / "evaluation.json").write_text(
            json.dumps(results, ensure_ascii=False, indent=2) + "\n", encoding="utf-8"
        )
        staging.rename(output)
    finally:
        if staging.exists():
            shutil.rmtree(staging)


def split_summary(examples):
    counts = tally(examples)
    return {
        "rows": len(examples),
        "groups": len({item.group_id for item in examples}),
        "by_language": dict(Counter(item.language for item in examples)),
        "by_intent_language": {f"{intent}/{language}": count
                               for (intent, language), count in sorted(counts.items())},
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--train", type=Path, required=True)
    parser.add_argument("--evaluation", type=Path, required=True)
    parser.add_argument("--intents", choices=ALLOWED_INTENTS, nargs="+", default=DEFAULT_INTENTS)
    parser.add_argument("--output", type=Path)
    parser.add_argument("--validate-only", action="store_true")
    parser.add_argument("--synthetic-pilot", action="store_true",
                        help="Use the separate synthetic CSV schema for a smoke test")
    args = parser.parse_args()
    intents = tuple(dict.fromkeys(args.intents))
    if len(intents) < 2:
        parser.error("Provide at least two intent labels.")
    if not args.validate_only and (args.output is None or args.output.exists()):
        parser.error("Training requires a new --output directory.")
    if args.synthetic_pilot and not args.validate_only and not args.output.name.startswith("synthetic-pilot"):
        parser.error("Synthetic run directories must start with synthetic-pilot.")
    try:
        train, train_hash = read_examples(args.train, intents, synthetic=args.synthetic_pilot)
        evaluation, evaluation_hash = read_examples(args.evaluation, intents, synthetic=args.synthetic_pilot)
        validate_isolation(train, evaluation)
        validate_coverage(train, evaluation, intents)
        if not args.validate_only:
            train_model(train, evaluation, intents,
                        {"train": train_hash, "evaluation": evaluation_hash}, args.output.resolve(),
                        synthetic=args.synthetic_pilot)
    except (OSError, ValueError, ImportError) as exc:
        parser.exit(2, f"Pipeline stopped: {exc}\n")
    print(json.dumps({
        "status": "validated" if args.validate_only else "trained_and_evaluated",
        "dataset_kind": "SYNTHETIC" if args.synthetic_pilot else "APPROVED_HUMAN",
        "train": split_summary(train), "evaluation": split_summary(evaluation),
    }, indent=2))


if __name__ == "__main__":
    main()
