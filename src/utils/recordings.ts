import { recordingSchema, type Cue, type Recording } from "../types/recording";
import { splitPhrases } from "./phrases";

const recordingFiles = import.meta.glob("/src/data/recordings/*.json", {
  import: "default",
});

/** Returns the recording of a speech, or null when none was published. */
export async function getRecording(
  filename: string,
): Promise<Recording | null> {
  const load = recordingFiles[`/src/data/recordings/${filename}.json`];
  return load ? recordingSchema.parse(await load()) : null;
}

export interface TimedPhrase {
  text: string;
  cue: Cue | null;
}

/**
 * Pairs the text of a speech item with its cues. When the text was edited after
 * the cues were generated the phrases no longer line up, so the whole item gets
 * one cue until `pnpm run generate-cues` runs again.
 */
export function timePhrases(
  text: string,
  cues: Array<Cue | null> | undefined,
): TimedPhrase[] {
  const phrases = splitPhrases(text);
  if (cues?.length === phrases.length) {
    return phrases.map((phrase, i) => ({ text: phrase, cue: cues[i] }));
  }
  return [{ text, cue: spanCues(cues ?? []) }];
}

/** The range from the first to the last known cue. */
export function spanCues(cues: Array<Cue | null>): Cue | null {
  const known = cues.filter((cue) => cue !== null);
  const last = known.at(-1);
  return last ? [known[0][0], last[1]] : null;
}
