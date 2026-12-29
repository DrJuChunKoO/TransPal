import { describe, expect, it } from "vitest";
import type { SpeechDetail } from "../types/speech";
import { recordingSchema } from "../types/recording";
import { splitPhrases } from "./phrases";
import { findActiveIndex, formatTimestamp } from "./playback";
import { getRecording, timePhrases } from "./recordings";

describe("splitPhrases", () => {
  it("ends phrases at punctuation and keeps numbers whole", () => {
    expect(splitPhrases("好，謝謝。預算是 3.5 億、20,000 人")).toEqual([
      "好，",
      "謝謝。",
      "預算是 3.5 億、20,000 人",
    ]);
    expect(splitPhrases("Yes, I do. Thanks")).toEqual([
      "Yes, ",
      "I do. ",
      "Thanks",
    ]);
  });

  it("keeps closing quotes with the phrase", () => {
    expect(splitPhrases("他說「好。」然後離開")).toEqual([
      "他說「好。」",
      "然後離開",
    ]);
  });
});

describe("timePhrases", () => {
  it("pairs each phrase with its cue", () => {
    expect(timePhrases("好，謝謝。", [[1, 2], null])).toEqual([
      { text: "好，", cue: [1, 2] },
      { text: "謝謝。", cue: null },
    ]);
  });

  it("times the whole item when the text changed after generation", () => {
    expect(
      timePhrases("好，非常，謝謝。", [
        [1, 2],
        [2, 4],
      ]),
    ).toEqual([{ text: "好，非常，謝謝。", cue: [1, 4] }]);
  });

  it("leaves items without cues untimed", () => {
    expect(timePhrases("好，謝謝。", undefined)).toEqual([
      { text: "好，謝謝。", cue: null },
    ]);
  });
});

describe("findActiveIndex", () => {
  const ranges = [
    { start: 1, end: 2 },
    { start: 2, end: 3 },
    { start: 10, end: 12 },
  ];

  it.each([
    [0, -1],
    [1, 0],
    [2, 1],
    [5, -1],
    [11, 2],
    [12, -1],
  ])("at %d s returns %d", (time, expected) => {
    expect(findActiveIndex(ranges, time)).toBe(expected);
  });

  it("handles an empty transcript", () => {
    expect(findActiveIndex([], 1)).toBe(-1);
  });
});

describe("formatTimestamp", () => {
  it.each([
    [0, "0:00"],
    [75.9, "1:15"],
    [3675, "1:01:15"],
  ])("formats %d s as %s", (seconds, expected) => {
    expect(formatTimestamp(seconds)).toBe(expected);
  });
});

describe("published recordings", () => {
  const recordings = import.meta.glob("/src/data/recordings/*.json", {
    import: "default",
    eager: true,
  });
  const speeches = import.meta.glob<SpeechDetail>("/public/speeches/*.json", {
    import: "default",
    eager: true,
  });

  it.each(Object.keys(recordings))("%s is valid and in order", (file) => {
    const { cues, duration } = recordingSchema.parse(recordings[file]);
    const speech =
      speeches[file.replace("/src/data/recordings", "/public/speeches")];
    expect(speech).toBeDefined();
    let previous = 0;
    for (const { id } of speech.content) {
      for (const cue of cues[id] ?? []) {
        if (!cue) continue;
        expect(cue[0]).toBeGreaterThanOrEqual(previous);
        expect(cue[1]).toBeGreaterThan(cue[0]);
        expect(cue[1]).toBeLessThanOrEqual(duration + 3);
        previous = cue[0];
      }
    }
  });

  it("returns null for speeches without a recording", async () => {
    expect(await getRecording("2024-03-19-interpellation")).toBeNull();
  });
});
