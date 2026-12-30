import { describe, expect, it } from "vitest";
import type { SearchData } from "../types/speech";
import { searchTranscripts, splitMatches } from "./search";

const speech = (name: string, ...texts: string[]): SearchData => ({
  name,
  date: "2025-01-01",
  filename: name,
  contentSummary: texts.map((text, i) => ({
    id: `${name}-${i}`,
    speaker: "部長",
    text,
  })),
});

describe("splitMatches", () => {
  it("marks every match and keeps the original letters", () => {
    expect(splitMatches("AI 與 ai", ["ai"])).toEqual([
      { text: "AI", match: true },
      { text: " 與 ", match: false },
      { text: "ai", match: true },
    ]);
  });

  it("treats special characters as plain text", () => {
    expect(splitMatches("C++ (beta)", ["c++"])[0]).toEqual({
      text: "C++",
      match: true,
    });
  });
});

describe("searchTranscripts", () => {
  it("returns nothing for a blank query", () => {
    expect(searchTranscripts([speech("a", "內容")], "  ")).toEqual([]);
  });

  it("ranks title matches above a few mentions", () => {
    const hits = searchTranscripts(
      [speech("其他", "核能", "核能"), speech("核能安全", "你好")],
      "核能",
    );
    expect(hits.map(({ name }) => name)).toEqual(["核能安全", "其他"]);
  });

  it("cuts long messages around the match and counts all of them", () => {
    const [hit] = searchTranscripts(
      [speech("a", "前".repeat(200) + "衛星" + "後".repeat(200), "衛星")],
      "衛星",
    );
    expect(hit.count).toBe(2);
    const text = hit.snippets[0].parts.map((p) => p.text).join("");
    expect(text).toMatch(/^…前+衛星後+…$/);
    expect(text.length).toBeLessThan(100);
  });

  it("links snippets to the message they quote", () => {
    const [hit] = searchTranscripts([speech("a", "無關", "衛星")], "衛星");
    expect(hit.snippets.map(({ id }) => id)).toEqual(["a-1"]);
  });

  it("finds Latin words from their start only", () => {
    const data = [speech("a", "UBI Taiwan"), speech("b", "生成式 AI")];
    expect(searchTranscripts(data, "ai").map(({ name }) => name)).toEqual([
      "b",
    ]);
  });

  it("needs every term and puts messages with all of them first", () => {
    const hits = searchTranscripts(
      [
        speech("只有一個", "AI", "AI", "AI"),
        speech("分開", "AI", "AI", "基本法"),
        speech("一起", "AI", "AI 基本法"),
      ],
      "AI 基本法",
    );
    expect(hits.map(({ name, count }) => [name, count])).toEqual([
      ["一起", 1],
      ["分開", 3],
    ]);
    expect(hits[0].snippets[0].id).toBe("一起-1");
  });
});
