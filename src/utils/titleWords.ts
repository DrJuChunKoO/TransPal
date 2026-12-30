const segmenter = new Intl.Segmenter("zh-TW", { granularity: "word" });

/**
 * Splits a title into words that should stay on one line. Chinese has no
 * spaces, so browsers would otherwise break in the middle of a word. Every
 * mark stays with the word it belongs to.
 */
export function splitTitleWords(text: string): string[] {
  const words: string[] = [];
  for (const { segment } of segmenter.segment(text)) {
    const last = words.length - 1;
    const sticksToPrevious = /^[\p{Pe}\p{Pf}\p{Po}\s]+$/u.test(segment);
    const previousIsOpen = last >= 0 && /[\p{Ps}\p{Pi}]$/u.test(words[last]);
    if (last >= 0 && (sticksToPrevious || previousIsOpen)) {
      words[last] += segment;
    } else {
      words.push(segment);
    }
  }
  return words;
}
