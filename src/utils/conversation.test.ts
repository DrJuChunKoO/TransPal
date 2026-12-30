import { describe, expect, it } from "vitest";
import type { SpeechContentItem } from "../types/speech";
import {
  flowParagraphs,
  groupTurns,
  guestLabel,
  mergeColumns,
  needsSpace,
  shortNames,
  speakerShares,
  splitSpeaker,
  voiceColumns,
  voicePath,
} from "./conversation";

let nextId = 0;
const say = (
  speaker: string,
  text: string,
  type: SpeechContentItem["type"] = "speech",
): SpeechContentItem => ({ id: `i${nextId++}`, speaker, text, type });

describe("groupTurns", () => {
  it("groups consecutive items by one speaker", () => {
    const blocks = groupTurns([
      say("葛如鈞委員", "早"),
      say("葛如鈞委員", "安"),
      say("部長", "早安"),
    ]);
    expect(blocks.map((b) => b.type === "turn" && b.items.length)).toEqual([
      2, 1,
    ]);
  });

  it("keeps dividers and meeting events, and lets them split a turn", () => {
    const blocks = groupTurns([
      say("主席", "先休息"),
      say("會議紀錄", "休息（11 時）", "event"),
      say("主席", "繼續開會"),
    ]);
    expect(blocks.map((b) => b.type)).toEqual(["turn", "divider", "turn"]);
  });
});

describe("meeting events", () => {
  it("adds the time of an event to the divider it repeats", () => {
    const blocks = groupTurns([
      say("", "午間休息", "divider"),
      say("會議紀錄", "休息（13 時 2 分）", "event"),
    ]);
    expect(blocks).toMatchObject([
      { type: "divider", text: "午間休息（13 時 2 分）" },
    ]);
  });
});

describe("flowParagraphs", () => {
  it("joins subtitle-sized fragments", () => {
    const items = ["科技，", "創新，", "娛樂。"].map((t) => say("a", t));
    expect(flowParagraphs(items)).toEqual([items]);
  });

  it("starts a paragraph at a sentence end once the last one is long", () => {
    const items = [say("a", "長".repeat(95) + "。"), say("a", "下一句。")];
    expect(flowParagraphs(items)).toHaveLength(2);
  });

  it("does not cut a sentence that is still going", () => {
    const items = [say("a", "長".repeat(95) + "，"), say("a", "還沒說完。")];
    expect(flowParagraphs(items)).toHaveLength(1);
  });

  it("still breaks transcripts without punctuation", () => {
    const items = Array.from({ length: 60 }, () => say("a", "沒有標點符號"));
    const paragraphs = flowParagraphs(items);
    expect(paragraphs.length).toBeGreaterThan(1);
    expect(paragraphs.flat()).toEqual(items);
  });
});

describe("needsSpace", () => {
  it("separates fragments only when punctuation does not", () => {
    expect(needsSpace("有點強", "寶博")).toBe(true);
    expect(needsSpace("科技，", "創新")).toBe(false);
    expect(needsSpace("Hello.", "World")).toBe(true);
  });
});

describe("voiceColumns", () => {
  it("splits the text evenly between the two sides", () => {
    const columns = voiceColumns(
      [say("葛如鈞委員", "一二三四"), say("部長", "五六七八")],
      4,
    );
    expect(columns.map((c) => [c.legislator, c.others])).toEqual([
      [1, 0],
      [1, 0],
      [0, 1],
      [0, 1],
    ]);
  });

  it("fills every column completely", () => {
    const content = Array.from({ length: 37 }, (_, i) =>
      say(i % 3 ? "部長" : "葛如鈞", "字".repeat((i * 7) % 23)),
    );
    for (const { legislator, others } of voiceColumns(content, 20)) {
      expect(legislator + others).toBeCloseTo(1);
    }
  });

  it("points each column at what is said there", () => {
    const first = say("葛如鈞", "一二");
    const second = say("部長", "三四");
    const columns = voiceColumns([first, second], 2);
    expect(columns.map(({ item }) => item)).toEqual([first, second]);
  });

  it("returns nothing for a conversation without speech", () => {
    expect(voiceColumns([say("", "公告", "markdown")], 10)).toEqual([]);
  });
});

describe("voicePath", () => {
  it("draws the legislator up, the others down, and skips silence", () => {
    const columns = [
      { legislator: 1, others: 0 },
      { legislator: 0, others: 1 },
    ];
    expect(voicePath(columns, "legislator")).toBe("M0.5 45v-40");
    expect(voicePath(columns, "others")).toBe("M1.5 55v40");
  });
});

describe("mergeColumns", () => {
  it("averages neighbours and keeps a shorter last group", () => {
    expect(
      mergeColumns(
        [
          { legislator: 1, others: 0 },
          { legislator: 0, others: 1 },
          { legislator: 0, others: 1 },
        ],
        2,
      ),
    ).toEqual([
      { legislator: 0.5, others: 0.5 },
      { legislator: 0, others: 1 },
    ]);
  });
});

describe("speakerShares", () => {
  it("measures shares by characters and ignores what is not spoken", () => {
    expect(
      speakerShares([
        say("主席", "一"),
        say("部長", "一二三"),
        say("會議紀錄", "休息", "event"),
      ]),
    ).toEqual([
      { name: "部長", share: 0.75 },
      { name: "主席", share: 0.25 },
    ]);
  });
});

describe("splitSpeaker", () => {
  it.each([
    ["莊鴻文少將-國防部作戰次長室", "莊鴻文少將", "國防部作戰次長室"],
    ["文化部 - 01", "文化部", "01"],
    ["Legislator KO Ju-Chun", "Legislator KO Ju-Chun", ""],
    ["部長", "部長", ""],
  ])("splits %s", (speaker, name, detail) => {
    expect(splitSpeaker(speaker)).toEqual({ name, detail });
  });
});

describe("guestLabel", () => {
  it("names an agency once and leaves out 葛如鈞 and his office", () => {
    expect(
      guestLabel([
        say("葛如鈞委員", "一"),
        say("葛如鈞委員辦公室", "一"),
        say("文化部 - 01", "一二三"),
        say("文化部 - 02", "一二"),
      ]),
    ).toBe("文化部");
  });

  it("counts everyone when there are more than two names", () => {
    expect(
      guestLabel([
        say("文化部 - 01", "一二三四"),
        say("文化部 - 02", "一二三"),
        say("部長", "一二"),
        say("司長", "一"),
      ]),
    ).toBe("文化部、部長等 4 位");
  });
});

describe("shortNames", () => {
  it("keeps the full name of speakers that share a short one", () => {
    expect([
      ...shortNames(["莊少將-國防部", "NCC - 甲", "NCC - 乙"]).values(),
    ]).toEqual(["莊少將", "NCC - 甲", "NCC - 乙"]);
  });
});
