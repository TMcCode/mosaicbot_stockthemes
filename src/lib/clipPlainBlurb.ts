/** Last index of a sentence-ending ". " / "! " / "? " (or terminal punct). */
function lastSentenceBoundary(s: string): number {
  const spaced = Math.max(s.lastIndexOf(". "), s.lastIndexOf("! "), s.lastIndexOf("? "));
  if (spaced >= 0) return spaced;
  const end = s.length - 1;
  if (end >= 0 && ".!?".includes(s[end]!)) return end;
  return -1;
}

/**
 * Clamp overview / desk blurbs for hero slots (~2–3 sentences).
 * Prefer a sentence boundary inside `maxChars`. If that leaves only a short
 * opener, pull the next complete sentence up to a modest hard cap so long
 * analogy sentences are not dropped.
 */
export function clipPlainBlurb(raw: string, maxChars = 480): string {
  const text = String(raw || "")
    .replace(/\s+/g, " ")
    .trim();
  if (!text) return "";
  if (text.length <= maxChars) return text;

  const hardCap = Math.min(text.length, Math.max(maxChars + 80, Math.round(maxChars * 1.2)));

  const primarySlice = text.slice(0, maxChars);
  let end = lastSentenceBoundary(primarySlice);
  if (end < 48) {
    const space = primarySlice.lastIndexOf(" ");
    const cut = space > 40 ? primarySlice.slice(0, space) : primarySlice;
    return `${cut.replace(/[.,;:]+$/, "").trim()}…`;
  }

  let out = text.slice(0, end + 1).trim();
  const sentenceMarks = out.match(/[.!?](?:\s|$)/g);
  const sentenceCount = sentenceMarks?.length ?? 0;
  const shortOpener = sentenceCount < 2 && out.length < Math.min(140, Math.round(maxChars * 0.45));

  if (shortOpener && hardCap > maxChars) {
    const extendedEnd = lastSentenceBoundary(text.slice(0, hardCap));
    if (extendedEnd > end) {
      out = text.slice(0, extendedEnd + 1).trim();
    }
  }

  return out;
}
