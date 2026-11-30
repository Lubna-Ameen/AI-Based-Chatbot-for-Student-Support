"""Validate reviewed student-question exports before loading model dependencies."""

from collections import Counter, defaultdict
import csv
from dataclasses import dataclass
from hashlib import sha256
from io import StringIO
import json
import re
import unicodedata

from text_processing import normalize, words

DEFAULT_INTENTS = (
    "graduation_requirements", "remaining_courses", "failed_courses", "gpa_cgpa",
    "academic_probation", "attendance", "level_transition", "course_registration",
    "prerequisites", "credit_hours", "academic_risk", "study_plan",
    "recommendations", "academic_regulations", "academic_support",
)
ALLOWED_INTENTS = (*DEFAULT_INTENTS, "out_of_scope")
LANGUAGES = ("en", "ar", "mixed")
REQUIRED = ("id", "text", "intent", "language", "group_id", "source_ref", "review")
CSV_FIELDS = (*REQUIRED, "source", "consent_ref")
OPAQUE = re.compile(r"[a-zA-Z0-9][a-zA-Z0-9_.:-]{0,127}\Z")
KNOWN_IDENTIFIER = re.compile(r"\b(?:\d{2}s\d{5,}|demo-\d[\w-]*)\b|\S+@\S+\.\S+", re.I)
NEAR_DUPLICATE_THRESHOLD = 0.85


@dataclass(frozen=True)
class Example:
    id: str
    text: str
    intent: str
    language: str
    group_id: str
    source_ref: str


def input_rows(path, content, *, synthetic=False):
    fields = REQUIRED if synthetic else CSV_FIELDS
    if synthetic and path.suffix.lower() != ".csv":
        raise ValueError("The synthetic pilot requires CSV inputs")
    if path.suffix.lower() == ".csv":
        reader = csv.DictReader(StringIO(content, newline=""), strict=True)
        try:
            if (reader.fieldnames is None or len(reader.fieldnames) != len(fields)
                    or set(reader.fieldnames) != set(fields)):
                raise ValueError(f"{path.name}: expected CSV columns: {', '.join(fields)}")
            for row in reader:
                location = f"{path.name}, line {reader.line_num}"
                if (None in row or any(value is None or not value.strip() for value in row.values())):
                    raise ValueError(f"{location}: expected one nonempty value per CSV column")
                for key in (() if synthetic else ("source", "consent_ref")):
                    if not OPAQUE.fullmatch(row[key]) or KNOWN_IDENTIFIER.search(row[key]):
                        raise ValueError(f"{location}: {key} must be a non-identifying code")
                yield location, {key: row[key] for key in REQUIRED}
        except csv.Error as exc:
            raise ValueError(f"{path.name}, line {reader.line_num}: invalid CSV") from exc
        return

    for number, line in enumerate(content.splitlines(), 1):
        if not line.strip():
            continue
        location = f"{path.name}, line {number}"
        try:
            row = json.loads(line)
        except json.JSONDecodeError as exc:
            raise ValueError(f"{location}: invalid JSON") from exc
        yield location, row


def read_examples(path, intents, *, synthetic=False):
    data = path.read_bytes()
    examples = []
    for location, row in input_rows(path, data.decode("utf-8-sig"), synthetic=synthetic):
        if not isinstance(row, dict) or set(row) != set(REQUIRED):
            raise ValueError(f"{location}: expected exactly these fields: {', '.join(REQUIRED)}")
        if any(not isinstance(row[key], str) or not row[key].strip() for key in REQUIRED):
            raise ValueError(f"{location}: expected nonempty strings")
        expected_review = "SYNTHETIC" if synthetic else "approved_authentic_deidentified"
        if row["review"] != expected_review:
            raise ValueError(f"{location}: expected review marker {expected_review}")
        if row["intent"] not in intents or row["language"] not in LANGUAGES:
            raise ValueError(f"{location}: unknown intent or language")
        if any(not OPAQUE.fullmatch(row[key]) or KNOWN_IDENTIFIER.search(row[key])
               for key in ("id", "group_id", "source_ref")):
            raise ValueError(f"{location}: IDs must be opaque references without personal identifiers")
        if (len(row["text"]) > 4000 or not words(normalize(row["text"]))
                or KNOWN_IDENTIFIER.search(row["text"])):
            raise ValueError(f"{location}: invalid question text or likely identifier")
        letter_names = [unicodedata.name(char, "") for char in normalize(row["text"]) if char.isalpha()]
        has_arabic = any(name.startswith("ARABIC ") for name in letter_names)
        has_latin = any(name.startswith("LATIN ") for name in letter_names)
        if ((row["language"] in ("ar", "mixed") and not has_arabic)
                or (row["language"] in ("en", "mixed") and not has_latin)
                or (row["language"] == "en" and has_arabic)):
            raise ValueError(f"{location}: language label conflicts with the question script")
        examples.append(Example(**{key: row[key] for key in REQUIRED if key != "review"}))
    return sorted(examples, key=lambda item: item.id), sha256(data).hexdigest()


def tally(examples):
    return Counter((example.intent, example.language) for example in examples)


def validate_coverage(train, evaluation, intents):
    missing = []
    for name, examples, floor in (("training", train, 20), ("evaluation", evaluation, 5)):
        groups = defaultdict(set)
        for example in examples:
            groups[example.intent, example.language].add(example.group_id)
        for intent in intents:
            for language in ("en", "ar"):
                count = len(groups[intent, language])
                if count < floor:
                    missing.append(f"{name} {intent}/{language}: {count} of {floor} independent groups")
    if missing:
        raise ValueError("Pilot coverage requirements unmet:\n  " + "\n  ".join(missing))


def fingerprint(text):
    return " ".join(words(normalize(text).replace("أ", "ا").replace("إ", "ا").replace("آ", "ا")))


def trigrams(text):
    padded = f" {text} "
    return {padded[index:index + 3] for index in range(len(padded) - 2)}


def validate_isolation(train, evaluation):
    seen = {}
    group_splits = {}
    for label, examples in (("train", train), ("evaluation", evaluation)):
        for item in examples:
            for kind, value in (("ID", item.id), ("source reference", item.source_ref),
                                ("normalized text", fingerprint(item.text))):
                if (kind, value) in seen:
                    raise ValueError(f"Repeated {kind} at {seen[kind, value]} and {item.id}")
                seen[kind, value] = item.id
            if group_splits.setdefault(item.group_id, label) != label:
                raise ValueError(f"Group appears in both splits: {item.group_id}")

    by_gram = defaultdict(list)
    train_sizes = {}
    for item in train:
        grams = trigrams(fingerprint(item.text))
        train_sizes[item.id] = len(grams)
        for gram in grams:
            by_gram[gram].append(item.id)
    for item in evaluation:
        grams = trigrams(fingerprint(item.text))
        overlap = Counter(train_id for gram in grams for train_id in by_gram.get(gram, ()))
        for train_id, common in overlap.items():
            similarity = 2 * common / (len(grams) + train_sizes[train_id])
            if similarity >= NEAR_DUPLICATE_THRESHOLD:
                raise ValueError(
                    f"Cross-split near-duplicate ({similarity:.2f}): {train_id} and {item.id}"
                )
