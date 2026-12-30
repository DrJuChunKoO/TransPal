import type { SearchData } from "../types/speech";

type Message = SearchData["contentSummary"][number];

export interface TextPart {
  text: string;
  match: boolean;
}

export interface SearchSnippet {
  id: string;
  speaker: string;
  parts: TextPart[];
}

export interface SearchHit {
  name: string;
  date: string;
  filename: string;
  /** How many messages match. */
  count: number;
  snippets: SearchSnippet[];
}

const MAX_SNIPPETS = 3;
const SNIPPET_LENGTH = 90;
/** Characters kept in front of the first match. */
const SNIPPET_LEAD = 24;
const TITLE_WEIGHT = 10;

export const toTerms = (query: string): string[] =>
  query.toLowerCase().split(/\s+/).filter(Boolean);

/**
 * Pattern for a term. Latin terms only match from the start of a word, so that
 * "AI" does not find "Taiwan".
 */
function termPattern(term: string): string {
  const escaped = term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return /^[a-z0-9]/.test(term) ? `(?<![a-z0-9])${escaped}` : escaped;
}

/** Splits text into matching and other parts, for `<mark>`. */
export function splitMatches(text: string, terms: string[]): TextPart[] {
  if (terms.length === 0) return [{ text, match: false }];
  // A capturing group makes split() keep the matches, at the odd indexes.
  return text
    .split(new RegExp(`(${terms.map(termPattern).join("|")})`, "gi"))
    .map((part, i) => ({ text: part, match: i % 2 === 1 }))
    .filter((part) => part.text);
}

/** Cuts a long message to the part around its first match. */
function excerpt(text: string, terms: string[]): string {
  if (text.length <= SNIPPET_LENGTH) return text;
  const pattern = new RegExp(terms.map(termPattern).join("|"), "i");
  const first = Math.max(0, text.search(pattern));
  const start = first > SNIPPET_LEAD ? first - SNIPPET_LEAD : 0;
  const end = start + SNIPPET_LENGTH;
  return `${start > 0 ? "…" : ""}${text.slice(start, end)}${end < text.length ? "…" : ""}`;
}

/**
 * Finds the conversations that contain every term, those with all terms in one
 * place first. Each hit quotes the messages that contain the most terms.
 */
export function searchTranscripts(
  data: SearchData[],
  query: string,
): SearchHit[] {
  const terms = toTerms(query);
  if (terms.length === 0) return [];
  const patterns = terms.map((term) => new RegExp(termPattern(term), "i"));
  const isIn = (text: string) => patterns.map((pattern) => pattern.test(text));
  const total = (found: boolean[]) => found.filter(Boolean).length;

  return data
    .flatMap(({ name, date, filename, contentSummary }) => {
      const inTitle = isIn(name);
      const messages = contentSummary.map((message: Message) => {
        const inText = isIn(message.text);
        const inSpeaker = isIn(message.speaker);
        const found = inText.map((inText, i) => inText || inSpeaker[i]);
        return { message, found, inText: total(inText) };
      });
      const hasAllTerms = terms.every(
        (_, i) => inTitle[i] || messages.some(({ found }) => found[i]),
      );
      if (!hasAllTerms) return [];

      const most = messages.reduce(
        (most, { found }) => Math.max(most, total(found)),
        0,
      );
      const matches = messages.filter(
        ({ found }) => most > 0 && total(found) === most,
      );
      const hit: SearchHit = {
        name,
        date,
        filename,
        count: matches.length,
        // Quotes that contain the words come before those that match by speaker.
        snippets: matches
          .toSorted((a, b) => b.inText - a.inText)
          .slice(0, MAX_SNIPPETS)
          .map(({ message: { id, speaker, text } }) => ({
            id,
            speaker,
            parts: splitMatches(excerpt(text, terms), terms),
          })),
      };
      return {
        hit,
        together: Math.max(most, total(inTitle)),
        score: total(inTitle) * TITLE_WEIGHT + matches.length,
      };
    })
    .sort((a, b) => b.together - a.together || b.score - a.score)
    .map(({ hit }) => hit);
}
