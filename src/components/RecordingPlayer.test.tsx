import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import RecordingPlayer from "./RecordingPlayer";

const source = {
  kind: "audio",
  url: "https://example.com/a.m4a",
  mimeType: "audio/mp4",
} as const;

const audio = () => document.querySelector("audio")!;
const phrase = (text: string) => screen.getByText(text);

/** Moves the fake recording and lets the highlight loop run. */
async function playTo(seconds: number) {
  audio().currentTime = seconds;
  await act(() => new Promise((resolve) => setTimeout(resolve, 60)));
}

async function openPlayer() {
  render(<RecordingPlayer source={source} duration={100} />);
  fireEvent.click(screen.getByRole("button", { name: /播放錄音/ }));
  await act(async () => {
    audio().dispatchEvent(new Event("loadedmetadata"));
  });
}

describe("RecordingPlayer", () => {
  let transcript: HTMLElement;

  beforeEach(() => {
    vi.stubGlobal(
      "ResizeObserver",
      class {
        observe() {}
        disconnect() {}
      },
    );
    let paused = true;
    const media = HTMLMediaElement.prototype;
    vi.spyOn(media, "paused", "get").mockImplementation(() => paused);
    vi.spyOn(media, "readyState", "get").mockReturnValue(4);
    vi.spyOn(media, "load").mockImplementation(() => {});
    vi.spyOn(media, "play").mockImplementation(function (this: HTMLElement) {
      paused = false;
      this.dispatchEvent(new Event("playing"));
      return Promise.resolve();
    });
    vi.spyOn(media, "pause").mockImplementation(function (this: HTMLElement) {
      paused = true;
      this.dispatchEvent(new Event("pause"));
    });
    transcript = document.createElement("div");
    transcript.innerHTML = `
      <button data-seek="20">0:20</button>
      <span data-start="1" data-end="2">第一句</span>
      <span data-start="20" data-end="22">第二句</span>`;
    document.body.append(transcript);
  });

  afterEach(() => {
    transcript.remove();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("loads nothing until the reader presses play", () => {
    render(<RecordingPlayer source={source} duration={100} />);
    expect(audio()).toBeNull();
  });

  it("highlights the phrase being spoken and clears it in silence", async () => {
    await openPlayer();
    await playTo(1.5);
    expect(phrase("第一句")).toHaveAttribute("data-active");
    await playTo(21);
    expect(phrase("第一句")).not.toHaveAttribute("data-active");
    expect(phrase("第二句")).toHaveAttribute("data-active");
    await playTo(50);
    expect(phrase("第二句")).not.toHaveAttribute("data-active");
  });

  it("starts from a timestamp while the player is closed", async () => {
    render(<RecordingPlayer source={source} duration={100} />);
    fireEvent.click(phrase("0:20"));
    await act(async () => {
      audio().dispatchEvent(new Event("loadedmetadata"));
    });
    expect(audio().currentTime).toBe(20);
  });

  it("seeks from phrases only while the player is open", async () => {
    render(<RecordingPlayer source={source} duration={100} />);
    fireEvent.click(phrase("第二句"));
    expect(audio()).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: /播放錄音/ }));
    fireEvent.click(phrase("第二句"));
    expect(audio().currentTime).toBe(20);
  });

  it("stops following when the reader scrolls, until asked to", async () => {
    await openPlayer();
    expect(screen.queryByText("回到播放位置")).toBeNull();
    fireEvent.wheel(window);
    fireEvent.click(screen.getByText("回到播放位置"));
    expect(screen.queryByText("回到播放位置")).toBeNull();
  });

  it("keeps following while the progress slider is dragged", async () => {
    await openPlayer();
    fireEvent.touchMove(screen.getByRole("slider"));
    expect(screen.queryByText("回到播放位置")).toBeNull();
    fireEvent.touchMove(document.body);
    expect(screen.getByText("回到播放位置")).toBeInTheDocument();
  });

  it("offers a retry when loading fails", async () => {
    await openPlayer();
    await act(async () => {
      audio().dispatchEvent(new Event("error"));
    });
    expect(screen.getByRole("alert")).toHaveTextContent("載入失敗");
    fireEvent.click(screen.getByRole("button", { name: "重試" }));
    expect(screen.queryByRole("alert")).toBeNull();
    expect(document.querySelectorAll("audio")).toHaveLength(1);
  });
});
