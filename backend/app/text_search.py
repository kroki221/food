import re
from typing import Set

TOKEN_RE = re.compile(r"[а-яёa-z0-9]+", re.IGNORECASE)

try:
    import snowballstemmer

    _ru = snowballstemmer.stemmer("russian")
    _en = snowballstemmer.stemmer("english")

    def _stem(token: str) -> str:
        if re.search(r"[а-яё]", token):
            return _ru.stemWord(token)
        return _en.stemWord(token)

except Exception:
    def _stem(token: str) -> str:
        return token


def tokens(text: str) -> list:
    if not text:
        return []
    return [match.group(0).lower() for match in TOKEN_RE.finditer(text)]


def stems(text: str) -> Set[str]:
    return {_stem(token) for token in tokens(text)}


def matches(query: str, stem_set: Set[str]) -> bool:
    needles = {_stem(token) for token in tokens(query)}
    if not needles:
        return True
    return needles.issubset(stem_set)
