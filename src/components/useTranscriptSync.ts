import { useCallback, useEffect, useRef, useState } from "react";
import { findActiveIndex, type TimeRange } from "@/utils/playback";

interface CueElement extends TimeRange {
  element: HTMLElement;
}

interface TranscriptSyncOptions {
  /** Highlighting runs only while the player is open. */
  open: boolean;
  getTime: () => number;
  /** Called about four times a second with the playback position. */
  onTime: (seconds: number) => void;
  /** Called when the reader picks a phrase or timestamp. */
  onSeek: (seconds: number) => void;
}

const TIME_UPDATE_MS = 250;
const SCROLL_KEYS = new Set([
  "ArrowUp",
  "ArrowDown",
  "PageUp",
  "PageDown",
  "Home",
  "End",
  " ",
]);
const TOP_MARGIN = 96;

/**
 * Connects the player with the server-rendered transcript: highlights the
 * phrase being spoken, keeps it in view and turns clicks into seeks.
 *
 * Markup contract (see TimedText.astro and SpeechContent.astro):
 * `[data-start][data-end]` is a phrase, `button[data-seek]` a timestamp.
 */
export function useTranscriptSync(options: TranscriptSyncOptions) {
  const { open } = options;
  const [following, setFollowing] = useState(true);
  const followingRef = useRef(true);
  const activeRef = useRef<HTMLElement | null>(null);
  const optionsRef = useRef(options);
  useEffect(() => {
    optionsRef.current = options;
  });

  const setFollow = useCallback((next: boolean) => {
    followingRef.current = next;
    setFollowing(next);
  }, []);

  const reveal = useCallback((element: HTMLElement, force = false) => {
    const { top, bottom } = element.getBoundingClientRect();
    const dock =
      parseFloat(
        document.documentElement.style.getPropertyValue("--player-height"),
      ) || 0;
    const visible = window.innerHeight - dock;
    if (!force && top >= TOP_MARGIN && bottom <= visible - 48) return;
    const distance = top - TOP_MARGIN - (visible - TOP_MARGIN) * 0.3;
    const jump =
      Math.abs(distance) > window.innerHeight * 2 ||
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    window.scrollBy({ top: distance, behavior: jump ? "instant" : "smooth" });
  }, []);

  const follow = useCallback(() => {
    setFollow(true);
    if (activeRef.current) reveal(activeRef.current, true);
  }, [reveal, setFollow]);

  useEffect(() => {
    const onClick = (event: MouseEvent) => {
      if (!(event.target instanceof Element)) return;
      const button = event.target.closest<HTMLElement>("button[data-seek]");
      if (button) {
        setFollow(true);
        optionsRef.current.onSeek(Number(button.dataset.seek));
        return;
      }
      // Phrases only react once the player is open, and never to a click that
      // ends a text selection or lands on a link.
      const phrase = event.target.closest<HTMLElement>("[data-start]");
      if (!phrase || !optionsRef.current.open) return;
      if (event.target.closest("a")) return;
      if (!window.getSelection()?.isCollapsed) return;
      setFollow(true);
      optionsRef.current.onSeek(Number(phrase.dataset.start));
    };
    document.addEventListener("click", onClick);
    return () => document.removeEventListener("click", onClick);
  }, [setFollow]);

  useEffect(() => {
    if (!open) return;
    const root = document.documentElement;
    const cues: CueElement[] = Array.from(
      document.querySelectorAll<HTMLElement>("[data-start]"),
      (element) => ({
        element,
        start: Number(element.dataset.start),
        end: Number(element.dataset.end),
      }),
    ).sort((a, b) => a.start - b.start);

    const activate = (next: HTMLElement | null) => {
      if (next === activeRef.current) return;
      activeRef.current?.removeAttribute("data-active");
      next?.setAttribute("data-active", "");
      activeRef.current = next;
      if (next && followingRef.current) reveal(next);
    };

    let frame = 0;
    let lastUpdate = 0;
    const tick = (now: number) => {
      const time = optionsRef.current.getTime();
      activate(cues[findActiveIndex(cues, time)]?.element ?? null);
      if (now - lastUpdate >= TIME_UPDATE_MS) {
        lastUpdate = now;
        optionsRef.current.onTime(time);
      }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);

    // Scroll events do not say who scrolled, so listen for the input instead.
    const stopFollowing = () => setFollow(false);
    const onTouchMove = ({ target }: TouchEvent) => {
      // Dragging the progress slider is not scrolling.
      if (!(target instanceof HTMLInputElement)) stopFollowing();
    };
    const onKeyDown = ({ key, target }: KeyboardEvent) => {
      const onControl =
        target instanceof Element &&
        target.closest("input, select, textarea, button, [contenteditable]");
      if (SCROLL_KEYS.has(key) && !onControl) stopFollowing();
    };
    const onPointerDown = ({ target }: PointerEvent) => {
      if (target === root) stopFollowing(); // the page scrollbar
    };
    window.addEventListener("wheel", stopFollowing, { passive: true });
    window.addEventListener("touchmove", onTouchMove, { passive: true });
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("pointerdown", onPointerDown);
    root.setAttribute("data-player-open", "");
    setFollow(true);

    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("wheel", stopFollowing);
      window.removeEventListener("touchmove", onTouchMove);
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("pointerdown", onPointerDown);
      root.removeAttribute("data-player-open");
      activate(null);
    };
  }, [open, reveal, setFollow]);

  return { following, setFollow, follow };
}
