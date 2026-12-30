"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import LucideLocateFixed from "~icons/lucide/locate-fixed";
import LucidePause from "~icons/lucide/pause";
import LucidePlay from "~icons/lucide/play";
import LucideRotateCcw from "~icons/lucide/rotate-ccw";
import LucideRotateCw from "~icons/lucide/rotate-cw";
import LucideX from "~icons/lucide/x";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import type { RecordingSource } from "@/types/recording";
import {
  createMediaEngine,
  sourceUrl,
  type MediaEngine,
  type PlaybackStatus,
} from "@/utils/mediaEngine";
import { useTranscriptSync } from "@/components/useTranscriptSync";
import { formatTimestamp } from "@/utils/playback";

const RATES = [0.75, 1, 1.25, 1.5, 2];
const SKIP_SECONDS = 10;

interface RecordingPlayerProps {
  source: RecordingSource;
  /** Length of the recording in seconds. */
  duration: number;
}

/**
 * Play button for the page header plus a bar docked to the bottom of the page.
 * The bar highlights the transcript rendered by `TimedText.astro`.
 */
export default function RecordingPlayer({
  source,
  duration,
}: RecordingPlayerProps) {
  const [status, setStatus] = useState<PlaybackStatus | "closed">("closed");
  const [time, setTime] = useState(0);
  const [rate, setRate] = useState(1);
  const engineRef = useRef<MediaEngine | null>(null);
  const mediaRef = useRef<HTMLDivElement>(null);
  const resumeAt = useRef(0);
  const reducedMotion = useReducedMotion();
  const open = status !== "closed";

  const start = (at: number) => {
    resumeAt.current = at;
    setTime(at);
    setStatus("loading");
  };

  const seek = useCallback(
    (seconds: number) => {
      const target = Math.min(Math.max(0, seconds), duration);
      setTime(target);
      engineRef.current?.seek(target);
    },
    [duration],
  );

  const { following, setFollow, follow } = useTranscriptSync({
    open,
    getTime: () => engineRef.current?.getTime() ?? resumeAt.current,
    onTime: setTime,
    onSeek: (seconds) => {
      if (!open) return start(seconds);
      seek(seconds);
      engineRef.current?.play();
    },
  });

  // The engine lives as long as the bar is open.
  useEffect(() => {
    if (!open || !mediaRef.current) return;
    const engine = createMediaEngine(source, {
      container: mediaRef.current,
      startAt: resumeAt.current,
      rate,
      onStatus: setStatus,
    });
    engineRef.current = engine;
    return () => {
      engine.destroy();
      engineRef.current = null;
    };
    // `source` is a constant prop and `rate` changes go through setRate().
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const seekAndFollow = (seconds: number) => {
    setFollow(true);
    seek(seconds);
  };

  const toggle = () => {
    if (status === "closed") return start(resumeAt.current);
    if (status === "error") return retry();
    if (status === "paused") engineRef.current?.play();
    else engineRef.current?.pause();
  };

  const retry = () => {
    const container = mediaRef.current;
    if (!container) return;
    engineRef.current?.destroy();
    engineRef.current = createMediaEngine(source, {
      container,
      startAt: time,
      rate,
      onStatus: setStatus,
    });
  };

  const close = () => {
    resumeAt.current = time;
    setStatus("closed");
  };

  const active = status === "playing" || status === "loading";

  return (
    <>
      <Button
        size="lg"
        className="h-11 cursor-pointer gap-2 rounded-full px-5"
        onClick={toggle}
      >
        {active ? <LucidePause /> : <LucidePlay />}
        {active ? "暫停錄音" : "播放錄音"}
        <span className="tabular-nums">{formatTimestamp(duration)}</span>
      </Button>
      {typeof document !== "undefined" &&
        createPortal(
          <AnimatePresence>
            {open && (
              <PlayerDock key="dock" reducedMotion={reducedMotion ?? false}>
                {!following && (
                  <Button
                    variant="outline"
                    className="bg-card absolute -top-12 left-1/2 h-9 -translate-x-1/2 rounded-full px-4 shadow-lg"
                    onClick={follow}
                  >
                    <LucideLocateFixed />
                    回到播放位置
                  </Button>
                )}
                <div
                  ref={mediaRef}
                  className={
                    source.kind === "youtube"
                      ? // YouTube requires a visible player of at least 200×200.
                        "bg-muted mb-2 h-50 w-full max-w-89 overflow-hidden rounded-2xl"
                      : "hidden"
                  }
                />
                {status === "error" && (
                  <p role="alert" className="text-destructive mb-2 text-sm">
                    錄音載入失敗，請稍後再試，或
                    <a
                      href={sourceUrl(source)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="underline underline-offset-4"
                    >
                      開啟原始錄音
                    </a>
                    。
                  </p>
                )}
                <div className="flex flex-wrap items-center gap-1 sm:flex-nowrap sm:gap-2">
                  <Button
                    size="icon-lg"
                    className="size-10 cursor-pointer rounded-full"
                    onClick={toggle}
                    aria-label={
                      status === "error" ? "重試" : active ? "暫停" : "播放"
                    }
                  >
                    {status === "loading" ? (
                      <Spinner />
                    ) : status === "error" ? (
                      <LucideRotateCw />
                    ) : active ? (
                      <LucidePause />
                    ) : (
                      <LucidePlay />
                    )}
                  </Button>
                  <Button
                    size="icon-lg"
                    className="size-10 cursor-pointer rounded-full"
                    variant="ghost"
                    aria-label={`倒退 ${SKIP_SECONDS} 秒`}
                    onClick={() => seekAndFollow(time - SKIP_SECONDS)}
                  >
                    <LucideRotateCcw />
                  </Button>
                  <Button
                    size="icon-lg"
                    className="size-10 cursor-pointer rounded-full"
                    variant="ghost"
                    aria-label={`快轉 ${SKIP_SECONDS} 秒`}
                    onClick={() => seekAndFollow(time + SKIP_SECONDS)}
                  >
                    <LucideRotateCw />
                  </Button>
                  <input
                    type="range"
                    className="player-slider order-first min-w-0 basis-full sm:order-none sm:mx-2 sm:flex-1 sm:basis-0"
                    style={
                      {
                        "--progress": `${(time / duration) * 100}%`,
                      } as React.CSSProperties
                    }
                    aria-label="播放進度"
                    aria-valuetext={`${formatTimestamp(time)}，共 ${formatTimestamp(duration)}`}
                    min={0}
                    max={Math.floor(duration)}
                    step={1}
                    value={Math.floor(time)}
                    onChange={(event) =>
                      seekAndFollow(event.target.valueAsNumber)
                    }
                  />
                  <span className="text-muted-foreground flex-1 text-xs whitespace-nowrap tabular-nums sm:flex-none">
                    {formatTimestamp(time)} / {formatTimestamp(duration)}
                  </span>
                  <select
                    aria-label="播放速度"
                    className="hover:bg-muted focus-visible:ring-ring/30 h-10 cursor-pointer rounded-full bg-transparent px-1 text-base outline-none focus-visible:ring-3 sm:px-2 sm:text-sm"
                    value={rate}
                    onChange={(event) => {
                      const next = Number(event.target.value);
                      setRate(next);
                      engineRef.current?.setRate(next);
                    }}
                  >
                    {RATES.map((value) => (
                      <option key={value} value={value}>
                        {value}×
                      </option>
                    ))}
                  </select>
                  <Button
                    size="icon-lg"
                    className="size-10 cursor-pointer rounded-full"
                    variant="ghost"
                    aria-label="關閉播放器"
                    onClick={close}
                  >
                    <LucideX />
                  </Button>
                </div>
              </PlayerDock>
            )}
          </AnimatePresence>,
          document.body,
        )}
    </>
  );
}

interface PlayerDockProps {
  reducedMotion: boolean;
  children: React.ReactNode;
}

/** Bottom bar that tells the rest of the page how much room it takes. */
function PlayerDock({ reducedMotion, children }: PlayerDockProps) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    const root = document.documentElement.style;
    const observer = new ResizeObserver(() =>
      root.setProperty("--player-height", `${element.offsetHeight}px`),
    );
    observer.observe(element);
    return () => {
      observer.disconnect();
      root.removeProperty("--player-height");
    };
  }, []);

  return (
    <motion.div
      ref={ref}
      role="region"
      aria-label="錄音播放器"
      className="pointer-events-none fixed inset-x-0 bottom-0 z-30 px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]"
      initial={reducedMotion ? { opacity: 0 } : { y: "100%" }}
      animate={reducedMotion ? { opacity: 1 } : { y: 0 }}
      exit={reducedMotion ? { opacity: 0 } : { y: "100%" }}
      transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
    >
      <div className="bg-card/90 ring-border pointer-events-auto relative mx-auto max-w-3xl rounded-3xl p-2.5 shadow-xl ring-1 backdrop-blur-xl">
        {children}
      </div>
    </motion.div>
  );
}
