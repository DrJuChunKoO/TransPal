import { useRef } from "react";
import { cn } from "@/lib/utils";
import {
  mergeColumns,
  VOICE_HEIGHT,
  voicePath,
  type MapColumn,
  type VoiceColumn,
} from "@/utils/conversation";

interface VoiceMapProps {
  columns: MapColumn[];
  /** Column under the pointer or the keyboard, if any. */
  active: number | null;
  onActive: (index: number | null) => void;
  onPick: (index: number) => void;
  /** Column the reader has reached. */
  position?: number | null;
  /** How many columns share one bar on phones. */
  narrowStep?: number;
  className?: string;
}

/**
 * Interactive version of `VoiceStrip.astro`: move along the conversation to
 * preview what was said, click or press Enter to go there. An invisible range
 * input on top brings keyboard and screen reader support.
 */
export default function VoiceMap({
  columns,
  active,
  onActive,
  onPick,
  position = null,
  narrowStep = 2,
  className,
}: VoiceMapProps) {
  const pointerDown = useRef(false);
  const last = columns.length - 1;
  const value = active ?? position ?? 0;

  const indexAt = (event: React.PointerEvent<HTMLElement>) => {
    const { left, width } = event.currentTarget.getBoundingClientRect();
    const index = Math.floor(((event.clientX - left) / width) * columns.length);
    return Math.min(last, Math.max(0, index));
  };

  return (
    <div
      className={cn(
        "voice has-focus-visible:ring-ring has-focus-visible:ring-offset-background relative rounded-md has-focus-visible:ring-2 has-focus-visible:ring-offset-4",
        className,
      )}
    >
      <Bars columns={columns} active={active} className="max-sm:hidden" />
      <Bars
        columns={mergeColumns(columns, narrowStep)}
        active={active === null ? null : Math.floor(active / narrowStep)}
        className="sm:hidden"
      />
      {position !== null && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute -inset-y-1 w-0.5 -translate-x-1/2 rounded-full bg-blue-600 dark:bg-blue-400"
          style={{ left: `${((position + 0.5) / columns.length) * 100}%` }}
        />
      )}
      <input
        type="range"
        min={0}
        max={last}
        value={value}
        aria-label="對話位置，按 Enter 前往"
        aria-valuetext={`${columns[value].speaker}：${columns[value].text}`}
        className="absolute inset-0 m-0 size-full cursor-pointer touch-pan-y opacity-0"
        // The thumb does not sit exactly under the pointer, so pointers are
        // measured below and only the keyboard goes through here.
        onChange={(event) => {
          if (!pointerDown.current) onActive(event.target.valueAsNumber);
        }}
        onKeyDown={(event) => {
          if (event.key === "Enter") onPick(value);
        }}
        onBlur={() => onActive(null)}
        onPointerDown={(event) => {
          if (event.button !== 0) return;
          pointerDown.current = true;
          onActive(indexAt(event));
        }}
        onPointerMove={(event) => onActive(indexAt(event))}
        onPointerUp={(event) => {
          if (event.button !== 0) return;
          pointerDown.current = false;
          onPick(indexAt(event));
        }}
        onPointerCancel={() => {
          pointerDown.current = false;
          onActive(null);
        }}
        onPointerLeave={() => {
          if (!pointerDown.current) onActive(null);
        }}
      />
    </div>
  );
}

interface BarsProps {
  columns: Pick<VoiceColumn, "legislator" | "others">[];
  active: number | null;
  className: string;
}

function Bars({ columns, active, className }: BarsProps) {
  return (
    <svg
      viewBox={`0 0 ${columns.length} ${VOICE_HEIGHT}`}
      preserveAspectRatio="none"
      aria-hidden="true"
      className={className}
      style={{ "--columns": columns.length } as React.CSSProperties}
    >
      <path className="voice-others" d={voicePath(columns, "others")} />
      <path className="voice-legislator" d={voicePath(columns, "legislator")} />
      {active !== null && (
        <g transform={`translate(${active} 0)`}>
          <path
            className="voice-active"
            d={
              voicePath([columns[active]], "legislator") +
              voicePath([columns[active]], "others")
            }
          />
        </g>
      )}
    </svg>
  );
}
