import { describe, expect, it } from "vitest";
import { splitTitleWords } from "./titleWords";

describe("splitTitleWords", () => {
  it("keeps words whole and loses no text", () => {
    const title = "借鏡韓國，打造台灣「電子競技振興法」";
    const words = splitTitleWords(title);
    expect(words.join("")).toBe(title);
    expect(words.some((word) => word.startsWith("台灣"))).toBe(true);
  });

  it("never starts a word with a closing mark or ends it with an opening one", () => {
    for (const word of splitTitleWords(
      "你好，世界！「測試」（一）：AI 基本法",
    )) {
      expect(word).not.toMatch(/^[，！」）：\s]|[「（]$/);
    }
  });
});
