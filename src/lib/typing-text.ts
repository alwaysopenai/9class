/**
 * Typing passages contain ONLY English letters (A-Z, a-z), spaces, periods
 * (.) and question marks (?). No commas, apostrophes, numbers or symbols.
 * This is the runtime safety net for the same rule the passage generator
 * applies; "don't" becomes "dont".
 */
export function cleanTypingText(text: string): string {
  return text
    .replace(/[^A-Za-z .?]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}
