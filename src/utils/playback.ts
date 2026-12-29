export interface TimeRange {
  start: number;
  end: number;
}

/**
 * Index of the range playing at `time`, or -1 between ranges.
 * `ranges` must be sorted by start.
 */
export function findActiveIndex(
  ranges: readonly TimeRange[],
  time: number,
): number {
  let low = 0;
  let high = ranges.length;
  while (low < high) {
    const middle = (low + high) >> 1;
    if (ranges[middle].start <= time) low = middle + 1;
    else high = middle;
  }
  const index = low - 1;
  return index >= 0 && time < ranges[index].end ? index : -1;
}

/** 75 → "1:15", 3675 → "1:01:15" */
export function formatTimestamp(seconds: number): string {
  const total = Math.max(0, Math.floor(seconds));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = String(total % 60).padStart(2, "0");
  return h > 0 ? `${h}:${String(m).padStart(2, "0")}:${s}` : `${m}:${s}`;
}
