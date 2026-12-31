"""Optional program extraction contract. Every proposed line must quote the input."""
from dataclasses import dataclass
from typing import Protocol


@dataclass(frozen=True)
class ExtractedWork:
    position: int
    source_line: str
    title: str
    composer: str | None = None
    encore: bool | None = None


class Extractor(Protocol):
    def __call__(self, text: str, /) -> list[ExtractedWork]: ...


def extract_for_review(text: str, extractor: Extractor) -> list[ExtractedWork]:
    if not text.strip() or len(text) > 50_000:
        raise ValueError("Supply program text between 1 and 50,000 characters.")
    entries = extractor(text)
    if len(entries) > 100:
        raise ValueError("Extraction exceeds the 100-item review limit.")
    for index, entry in enumerate(entries, start=1):
        if (not isinstance(entry, ExtractedWork) or entry.position != index or
                not entry.title.strip() or not entry.source_line.strip() or entry.source_line not in text):
            raise ValueError("Every entry needs a title, sequential position and an exact quote from the input.")
    return entries
