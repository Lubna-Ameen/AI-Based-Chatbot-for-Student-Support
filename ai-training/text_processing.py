"""Unicode-aware feature extraction shared by training and inference."""

import re
import unicodedata

ARABIC_MARKS = re.compile(r"[\u0640\u064b-\u065f\u0670]")
WORD_OR_CODE = re.compile(r"[^\W_]+(?:[-/][^\W_]+)*", re.UNICODE)


def normalize(text):
    """Normalize presentation variants while retaining words, digits and code separators."""
    normalized = unicodedata.normalize("NFKC", text).casefold()
    return " ".join(ARABIC_MARKS.sub("", normalized).split())


def words(text):
    return WORD_OR_CODE.findall(text)
