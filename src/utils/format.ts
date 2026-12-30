/** Dates in the data are days without a time zone, so they are read as UTC. */
const format = (options: Intl.DateTimeFormatOptions) => {
  const formatter = new Intl.DateTimeFormat("zh-TW", {
    ...options,
    timeZone: "UTC",
  });
  return (date: string) => formatter.format(new Date(date));
};

/** 2026年6月11日 */
export const formatDate = format({
  year: "numeric",
  month: "long",
  day: "numeric",
});

/** 6月11日 */
export const formatMonthDay = format({ month: "long", day: "numeric" });

/** 4380 → "1 小時 13 分" */
export function formatDuration(seconds: number): string {
  const minutes = Math.max(1, Math.round(seconds / 60));
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  if (hours === 0) return `${rest} 分鐘`;
  return rest === 0 ? `${hours} 小時` : `${hours} 小時 ${rest} 分`;
}

export function escapeHtml(text: string): string {
  return text.replace(
    /[&<>"]/g,
    (character) => `&#${character.charCodeAt(0)};`,
  );
}
