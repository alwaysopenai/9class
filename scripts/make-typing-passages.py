import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
chapters = json.loads((ROOT / "src" / "data" / "pctb-chapters.json").read_text(encoding="utf-8"))

# Each passage is an exact excerpt from the real PCTB chapter text. No text is invented.
SELECTIONS = [
    ("physics", 1, "KEY POINTS", "summary"),
    ("physics", 2, "KEY POINTS", "summary"),
    ("physics", 3, "3.1 Concept of Force", "section"),
    ("physics", 7, "KEY POINTS", "summary"),
    ("chemistry", 1, "1.2: States of Matter", "section"),
    ("chemistry", 5, "5.1 System", "section"),
    ("chemistry", 7, "7.1 Acids and Bases", "section"),
    ("biology", 1, "1.1- BIOLOGY AND ITS BRANCHES", "section"),
    ("biology", 4, "4.1- CELL CYCLE", "section"),
    ("biology", 9, "9.1- NUTRITION IN PLANTS", "section"),
    ("mathematics", 1, "1.1. Introduction to Real Numbers", "section"),
]


def find_case_insensitive(text: str, needle: str) -> int:
    return text.lower().find(needle.lower())


def clean_excerpt(text: str, limit: int = 2200) -> str:
    text = text.replace("\n", " ")
    text = re.sub(r"\s+", " ", text)
    text = re.sub(r"(Physics IX|Chemistry - IX|Mathematics 9)\s*\d*", " ", text)
    text = re.sub(r"eLearn\.Punjab\s*V:\s*1\.1", " ", text)
    text = re.sub(r"\s+", " ", text).strip()
    if len(text) <= limit:
        return text
    cut = text.rfind(". ", 0, limit)
    if cut < limit * 0.65:
        cut = text.rfind(" ", 0, limit)
    return text[:cut].strip()


passages = []
for idx, (subject_slug, chapter_no, marker, kind) in enumerate(SELECTIONS, start=1):
    chapter = next(
        c for c in chapters
        if c["subject_slug"] == subject_slug and c["chapter_no"] == chapter_no
    )
    start = find_case_insensitive(chapter["content_text"], marker)
    if start < 0:
        raise SystemExit(f"Marker not found: {subject_slug} {chapter_no} {marker}")
    excerpt = chapter["content_text"][start:]
    if kind == "summary":
        end = len(excerpt)
        for stop in ("QUESTIONS", "PROBLEMS", "EXERCISE", "REVIEW EXERCISE", "TEST YOURSELF"):
            pos = find_case_insensitive(excerpt, stop)
            if 200 < pos < end:
                end = pos
        excerpt = excerpt[:end]
    if marker.upper().startswith("SUMMARY"):
        excerpt = re.sub(r"^SUMMARY\s*", "", excerpt, flags=re.I)
    else:
        excerpt = re.sub(re.escape(marker) + r"\s*", "", excerpt, count=1, flags=re.I)
    text = clean_excerpt(excerpt)
    if len(text) < 700:
        raise SystemExit(f"Passage too short: {subject_slug} {chapter_no} ({len(text)})")
    passages.append(
        {
            "id": f"{subject_slug}-{chapter_no}",
            "subject": chapter["subject"],
            "chapter_no": chapter_no,
            "chapter_title": chapter["title"],
            "text": text,
            "source": chapter["source"],
            "source_pages": chapter["source_pages"],
            "characters": len(text),
        }
    )
    print(f"{idx:02} {chapter['subject']} {chapter_no}: {chapter['title']} ({len(text)} chars)")

out = ROOT / "src" / "data" / "typing-passages.json"
out.parent.mkdir(parents=True, exist_ok=True)
out.write_text(json.dumps(passages, ensure_ascii=False, indent=2), encoding="utf-8")
print(f"\nWrote {len(passages)} real passages to {out} ({out.stat().st_size:,} bytes)")
