"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, MotionConfig, motion } from "motion/react";
import VoiceMap from "@/components/VoiceMap";
import type { MapColumn } from "@/utils/conversation";

/** Part of the window height at which a passage counts as being read. */
const READING_LINE = 0.35;

interface SpeechMapProps {
  columns: MapColumn[];
}

/**
 * Map of the conversation. On wide screens it stands beside the page, in the
 * padding of the nearest positioned parent. On narrow ones it lies in the page
 * header, and once that scrolls out of view a small copy moves into the site
 * navigation. Both the upright map and the copy show the reading position.
 */
export default function SpeechMap({ columns }: SpeechMapProps) {
  const headerRef = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState<number | null>(null);
  const [position, setPosition] = useState<number | null>(null);
  const [dock, setDock] = useState<HTMLElement | null>(null);

  useEffect(() => {
    const navDock = document.getElementById("nav-dock");
    const messages = columns.map(({ id }) => document.getElementById(id));
    const topOf = (index: number) =>
      messages[index]?.getBoundingClientRect().top ?? Infinity;

    let frame = 0;
    const update = () => {
      frame = 0;
      const header = headerRef.current?.getBoundingClientRect();
      if (!header) return;
      // The map in the header is not displayed while the upright one is.
      const upright = header.height === 0;
      const docked = !upright && header.bottom < 64;
      setDock(docked ? navDock : null);
      if (!docked && !upright) return;

      // Last column whose message starts above the reading line.
      // The line sinks near the end of the page, so that the end is reached.
      const { innerHeight, scrollY } = window;
      const below =
        document.documentElement.scrollHeight - scrollY - innerHeight;
      const line = Math.max(innerHeight * READING_LINE, innerHeight - below);
      let low = 0;
      let high = columns.length;
      while (low < high) {
        const middle = (low + high) >> 1;
        if (topOf(middle) <= line) low = middle + 1;
        else high = middle;
      }
      setPosition(Math.max(0, low - 1));
    };
    const schedule = () => {
      frame ||= requestAnimationFrame(update);
    };
    update();
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
    };
  }, [columns]);

  const goTo = (index: number) => {
    const { id } = columns[index];
    const phrase = document.documentElement.hasAttribute("data-player-open")
      ? document.getElementById(id)?.querySelector<HTMLElement>("[data-start]")
      : null;
    // While the player is open a click on a phrase plays from there.
    if (phrase) phrase.click();
    // Setting the same hash again would not scroll.
    else if (window.location.hash === `#${id}`)
      document.getElementById(id)?.scrollIntoView();
    else window.location.hash = id;
  };

  const preview = active === null ? null : columns[active];

  return (
    <>
      <div
        ref={headerRef}
        className="[view-transition-name:conversation] lg:hidden"
      >
        <VoiceMap
          columns={columns}
          active={dock ? null : active}
          onActive={setActive}
          onPick={goTo}
          className="voice-draw h-24 sm:h-32"
        />
        <p className="text-muted-foreground mt-4 flex h-6 items-center gap-5 text-sm">
          {preview && !dock ? (
            <span className="truncate">
              <span className="text-foreground font-semibold">
                {preview.speaker}
              </span>
              <span className="ml-3">{preview.text}</span>
            </span>
          ) : (
            <>
              <LegendKey className="bg-foreground" label="葛如鈞" />
              <LegendKey className="bg-(--voice-others)" label="其他人" />
            </>
          )}
        </p>
      </div>
      <div className="absolute top-0 right-0 bottom-8 hidden w-24 lg:block print:hidden">
        {/* The space below keeps clear of the chat button and the player. */}
        <div className="sticky top-[calc(var(--nav-height)+1.5rem)] flex h-[calc(100dvh-var(--nav-height)-6.5rem-var(--player-height,0px))] max-h-full flex-col gap-3">
          <p className="text-muted-foreground grid grid-cols-2 gap-3 text-xs">
            <span className="text-foreground text-right">葛如鈞</span>
            <span>其他人</span>
          </p>
          <div className="relative min-h-0 flex-1">
            <VoiceMap
              columns={columns}
              active={active}
              position={position}
              onActive={setActive}
              onPick={goTo}
              vertical
              className="voice-draw h-full"
            />
            {preview && active !== null && (
              <div
                className="bg-popover ring-border pointer-events-none absolute right-[calc(100%+1rem)] z-10 w-72 -translate-y-1/2 rounded-2xl px-4 py-3 shadow-lg ring-1"
                style={{
                  top: `clamp(2.5rem, ${((active + 0.5) / columns.length) * 100}%, 100% - 2.5rem)`,
                }}
              >
                <Preview {...preview} />
              </div>
            )}
          </div>
        </div>
      </div>
      {typeof document !== "undefined" &&
        document.getElementById("nav-dock") &&
        createPortal(
          <MotionConfig reducedMotion="user">
            <AnimatePresence>
              {dock && (
                <motion.div
                  key="dock"
                  className="relative"
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: 8 }}
                  transition={{ duration: 0.2, ease: [0.23, 1, 0.32, 1] }}
                >
                  <VoiceMap
                    columns={columns}
                    active={active}
                    position={position}
                    onActive={setActive}
                    onPick={goTo}
                    narrowStep={4}
                    className="h-8"
                  />
                  {preview && (
                    <div className="bg-popover ring-border pointer-events-none fixed inset-x-4 top-[calc(var(--nav-height)+0.5rem)] rounded-2xl px-4 py-3 text-sm shadow-lg ring-1 sm:absolute sm:inset-x-0 sm:top-[calc(100%+1.25rem)]">
                      <Preview {...preview} />
                    </div>
                  )}
                </motion.div>
              )}
            </AnimatePresence>
          </MotionConfig>,
          document.getElementById("nav-dock")!,
        )}
    </>
  );
}

function Preview({ speaker, text }: Pick<MapColumn, "speaker" | "text">) {
  return (
    <>
      <p className="font-semibold">{speaker}</p>
      <p className="text-muted-foreground mt-0.5 line-clamp-2">{text}</p>
    </>
  );
}

function LegendKey({ className, label }: { className: string; label: string }) {
  return (
    <span className="flex items-center gap-2">
      <span className={`h-3.5 w-1 rounded-full ${className}`} />
      {label}
    </span>
  );
}
