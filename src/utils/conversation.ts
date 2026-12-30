import type { SpeechContentItem } from "../types/speech";

/** Consecutive speech items by one speaker. */
export interface Turn {
  type: "turn";
  speaker: string;
  items: SpeechContentItem[];
}

export type Block =
  | Turn
  | { type: "divider"; id: string; text: string }
  | { type: "markdown"; id: string; text: string };

/** Every spelling the transcripts use for 葛如鈞 himself, not for his office. */
const LEGISLATOR_NAMES = new Set([
  "葛如鈞委員",
  "葛如鈞",
  "Legislator KO Ju-Chun",
]);

export const isLegislator = (speaker: string) => LEGISLATOR_NAMES.has(speaker);

export function groupTurns(content: SpeechContentItem[]): Block[] {
  const blocks: Block[] = [];
  for (const item of content) {
    const last = blocks.at(-1);
    if (item.type === "speech") {
      if (last?.type === "turn" && last.speaker === item.speaker) {
        last.items.push(item);
      } else {
        blocks.push({ type: "turn", speaker: item.speaker, items: [item] });
      }
    } else if (item.type === "event" && last?.type === "divider") {
      // An event repeats the divider before it and adds the time.
      last.text += item.text.match(/（[^）]*）$/)?.[0] ?? "";
    } else {
      const type = item.type === "markdown" ? "markdown" : "divider";
      blocks.push({ type, id: item.id, text: item.text });
    }
  }
  return blocks;
}

export const isTurn = (block: Block): block is Turn => block.type === "turn";

/** A paragraph ends at a full stop once it is this long… */
const PARAGRAPH_MIN = 90;
/** …or anywhere once it is this long, because some transcripts have no stops. */
const PARAGRAPH_MAX = 220;
const SENTENCE_END = /[。！？!?….][」』）)"”]*\s*$/;

/**
 * Many transcripts are cut like subtitles, a few words per item. This gathers
 * the items of a turn into paragraphs that are comfortable to read.
 */
export function flowParagraphs(
  items: SpeechContentItem[],
): SpeechContentItem[][] {
  const paragraphs: SpeechContentItem[][] = [];
  let length = 0;
  for (const item of items) {
    const previous = paragraphs.at(-1)?.at(-1);
    const full =
      length >= PARAGRAPH_MAX ||
      (length >= PARAGRAPH_MIN && SENTENCE_END.test(previous?.text ?? ""));
    if (!previous || full) {
      paragraphs.push([item]);
      length = item.text.length;
    } else {
      paragraphs.at(-1)!.push(item);
      length += item.text.length;
    }
  }
  return paragraphs;
}

/** Whether two joined items need a space so that their words do not touch. */
export function needsSpace(previous: string, next: string): boolean {
  return !/[，。！？、；：…」』）\s]$/.test(previous) && !/^\s/.test(next);
}

/** One slice of a transcript. All slices of a conversation hold equally much text. */
export interface VoiceColumn {
  /** Share of the slice spoken by 葛如鈞, from 0 to 1. */
  legislator: number;
  /** Share of the slice spoken by everyone else, from 0 to 1. */
  others: number;
  /** The item spoken in the middle of the slice. */
  item: SpeechContentItem;
}

export function voiceColumns(
  content: SpeechContentItem[],
  count: number,
): VoiceColumn[] {
  const items = content.filter(({ type, text }) => type === "speech" && text);
  const total = items.reduce((sum, { text }) => sum + text.length, 0);
  if (total === 0) return [];

  const columns: VoiceColumn[] = Array.from({ length: count }, () => ({
    legislator: 0,
    others: 0,
    item: items[0],
  }));
  let offset = 0;
  for (const item of items) {
    const from = (offset / total) * count;
    offset += item.text.length;
    const to = (offset / total) * count;
    const side = isLegislator(item.speaker) ? "legislator" : "others";
    for (let i = Math.floor(from); i < Math.min(count, to); i++) {
      columns[i][side] += Math.min(to, i + 1) - Math.max(from, i);
      if (from <= i + 0.5 && i + 0.5 < to) columns[i].item = item;
    }
  }
  return columns;
}

/** A `VoiceColumn` with only what an interactive map needs in the browser. */
export interface MapColumn {
  legislator: number;
  others: number;
  /** Id of the message spoken here. */
  id: string;
  speaker: string;
  text: string;
}

const PREVIEW_LENGTH = 80;

export function mapColumns(
  content: SpeechContentItem[],
  count: number,
): MapColumn[] {
  return voiceColumns(content, count).map(({ legislator, others, item }) => ({
    legislator: Number(legislator.toFixed(2)),
    others: Number(others.toFixed(2)),
    id: item.id,
    speaker: item.speaker,
    text:
      item.text.length > PREVIEW_LENGTH
        ? `${item.text.slice(0, PREVIEW_LENGTH)}…`
        : item.text,
  }));
}

export const VOICE_HEIGHT = 100;
const AXIS_GAP = 5;
const MIN_SHARE = 0.03;

/**
 * SVG path with one vertical stroke per column, `VOICE_HEIGHT` tall and one
 * unit wide per column. 葛如鈞 goes up from the middle, everyone else down.
 */
export function voicePath(
  columns: Pick<VoiceColumn, "legislator" | "others">[],
  side: "legislator" | "others",
): string {
  const middle = VOICE_HEIGHT / 2;
  const direction = side === "legislator" ? -1 : 1;
  const start = middle + direction * AXIS_GAP;
  const reach = middle - AXIS_GAP * 2;
  return columns
    .map((column, i) => {
      const share = Math.min(1, column[side]);
      if (share < MIN_SHARE) return "";
      return `M${i + 0.5} ${start}v${Math.round(direction * share * reach)}`;
    })
    .join("");
}

/** Averages every `size` columns into one, for narrow screens. */
export function mergeColumns(
  columns: Pick<VoiceColumn, "legislator" | "others">[],
  size: number,
): Pick<VoiceColumn, "legislator" | "others">[] {
  return Array.from({ length: Math.ceil(columns.length / size) }, (_, i) => {
    const group = columns.slice(i * size, (i + 1) * size);
    const average = (side: "legislator" | "others") =>
      group.reduce((sum, column) => sum + column[side], 0) / group.length;
    return { legislator: average("legislator"), others: average("others") };
  });
}

export interface SpeakerShare {
  name: string;
  /** Share of all spoken characters, from 0 to 1. */
  share: number;
}

/** Everyone who speaks, by how much they say. */
export function speakerShares(content: SpeechContentItem[]): SpeakerShare[] {
  const lengths = new Map<string, number>();
  let total = 0;
  for (const { type, speaker, text } of content) {
    if (type !== "speech" || !speaker) continue;
    lengths.set(speaker, (lengths.get(speaker) ?? 0) + text.length);
    total += text.length;
  }
  return [...lengths]
    .map(([name, length]) => ({ name, share: total ? length / total : 0 }))
    .sort((a, b) => b.share - a.share);
}

/** "莊鴻文少將-國防部作戰次長室" → the person, and the unit after the dash. */
export function splitSpeaker(speaker: string): {
  name: string;
  detail: string;
} {
  const [name, ...rest] = speaker.split(/\s*[-–—]\s*(?=\S)/);
  // "Ju-Chun" is a name, not a person with a unit.
  if (/[A-Za-z]$/.test(name) && /^[A-Za-z]/.test(rest[0] ?? "")) {
    return { name: speaker, detail: "" };
  }
  return { name, detail: rest.join("-") };
}

/**
 * Names without the unit, by speaker. Speakers that would end up with the same
 * name, such as several people of one agency, keep the full one.
 */
export function shortNames(speakers: string[]): Map<string, string> {
  const names = speakers.map((speaker) => splitSpeaker(speaker).name);
  return new Map(
    speakers.map((speaker, i) => {
      const isShared = names.indexOf(names[i]) !== names.lastIndexOf(names[i]);
      return [speaker, isShared ? speaker : names[i]];
    }),
  );
}

/** Whom 葛如鈞 talked with, most talkative first: "甲、乙等 5 位". */
export function guestLabel(content: SpeechContentItem[]): string {
  const guests = speakerShares(content)
    .map(({ name }) => name)
    .filter((name) => !name.includes("葛如鈞") && !isLegislator(name));
  // Several people of one agency are named once, but all of them count.
  const names = [...new Set(guests.map((guest) => splitSpeaker(guest).name))];
  const shown = names.slice(0, 2).join("、");
  return names.length > 2 ? `${shown}等 ${guests.length} 位` : shown;
}
