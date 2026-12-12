/**
 * Typing passages keep normal English punctuation: commas, periods,
 * question marks, exclamation marks and apostrophes ("don't" stays
 * "don't"), plus digits inside normal prose. Difficult signs and OCR
 * garbage symbols (*, ¢, », @, #, brackets, formula fragments) are removed.
 * This is the runtime safety net for the same rule the passage generator
 * applies.
 */
export function cleanTypingText(text: string): string {
  return text
    .replace(/[‘’]/g, "'")
    .replace(/[^A-Za-z0-9 ,.!?';:]/g, " ")
    .replace(/\s+/g, " ")
    .replace(/\s+([,.!?;:])/g, "$1")
    .replace(/([,;:])\s*(?=[A-Za-z])/g, "$1 ")
    .replace(/([.!?])\s*(?=[A-Z])/g, "$1 ")
    .replace(/([,.!?;:])\1+/g, "$1")
    .trim();
}
