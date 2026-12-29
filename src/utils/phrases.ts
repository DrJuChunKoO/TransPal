// A phrase is the unit the recording player highlights: text up to and
// including its closing punctuation. ASCII punctuation only ends a phrase when
// whitespace follows, so "3.5" and "20,000" stay whole.
const PHRASE_END =
  /(?:[，。！？；：…]+|[,.!?;:]+(?=\s|$)|\n+)[」』）”’)"]*\s*/g;

/** Splits text into phrases. Joining the result always gives the input back. */
export function splitPhrases(text: string): string[] {
  const phrases: string[] = [];
  let from = 0;
  for (const match of text.matchAll(PHRASE_END)) {
    const to = match.index + match[0].length;
    phrases.push(text.slice(from, to));
    from = to;
  }
  if (from < text.length) phrases.push(text.slice(from));
  return phrases;
}
