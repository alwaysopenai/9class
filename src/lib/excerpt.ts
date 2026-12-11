const STOP_WORDS = new Set([
  "about",
  "after",
  "again",
  "also",
  "answer",
  "because",
  "been",
  "before",
  "being",
  "between",
  "both",
  "could",
  "does",
  "doing",
  "during",
  "each",
  "from",
  "have",
  "having",
  "into",
  "more",
  "most",
  "other",
  "over",
  "same",
  "should",
  "some",
  "such",
  "than",
  "that",
  "their",
  "them",
  "then",
  "there",
  "these",
  "they",
  "this",
  "those",
  "through",
  "under",
  "very",
  "what",
  "when",
  "where",
  "which",
  "while",
  "with",
  "would",
  "your",
  "chapter",
  "explain",
  "define",
  "describe",
  "tell",
  "give",
  "please",
  "class",
  "physics",
  "chemistry",
  "biology",
  "mathematics",
  "maths",
]);

/**
 * Returns an exact excerpt from the real chapter text that overlaps with the
 * student's question. Used only when AI is unavailable, so no answer is faked.
 */
export function findChapterExcerpt(
  text: string,
  question: string,
  maxChars = 1500,
): string | null {
  const terms = Array.from(
    new Set(
      (question.toLowerCase().match(/[a-z0-9][a-z0-9'-]{2,}/g) ?? []).filter(
        (word) => word.length >= 4 && !STOP_WORDS.has(word),
      ),
    ),
  );
  if (terms.length === 0) return null;

  const paragraphs = text
    .split(/\n\s*\n|\r\n\s*\r\n/)
    .map((paragraph) => paragraph.replace(/[ \t]+/g, " ").trim())
    .filter((paragraph) => paragraph.length > 80);

  let bestIndex = -1;
  let bestScore = 0;
  paragraphs.forEach((paragraph, index) => {
    const lower = paragraph.toLowerCase();
    let score = 0;
    for (const term of terms) {
      if (lower.includes(term)) score += 1;
    }
    if (score > bestScore) {
      bestScore = score;
      bestIndex = index;
    }
  });

  if (bestIndex < 0 || bestScore === 0) return null;

  let excerpt = paragraphs[bestIndex];
  let before = bestIndex - 1;
  let after = bestIndex + 1;
  while (excerpt.length < maxChars * 0.55 && after < paragraphs.length) {
    const next = paragraphs[after];
    if (!next || excerpt.length + next.length > maxChars) break;
    excerpt += `\n\n${next}`;
    after += 1;
  }
  while (
    excerpt.length < maxChars * 0.55 &&
    before >= 0 &&
    excerpt.length + paragraphs[before].length <= maxChars
  ) {
    excerpt = `${paragraphs[before]}\n\n${excerpt}`;
    before -= 1;
  }

  if (excerpt.length > maxChars) {
    const cut = excerpt.lastIndexOf(". ", maxChars);
    excerpt = excerpt.slice(0, cut > maxChars * 0.6 ? cut + 1 : maxChars).trim();
  }
  return excerpt.trim() || null;
}
