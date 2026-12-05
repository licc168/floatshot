import type { HistoryItem } from "../types";

export function formatDisplayName(
  item: Pick<HistoryItem, "name" | "width" | "height">,
  fallback: string,
): string {
  const trimmed = item.name.trim();
  if (/^(截图|Capture)\s+\d{10,}(?:-\d+)?$/i.test(trimmed)) {
    return item.width > 0 && item.height > 0 ? `${item.width} × ${item.height}` : fallback;
  }
  return trimmed || fallback;
}

export function formatWhen(ms: number): string {
  const date = new Date(ms);
  if (Number.isNaN(date.getTime())) return "";
  const now = new Date();
  const pad = (value: number) => String(value).padStart(2, "0");
  const time = `${pad(date.getHours())}:${pad(date.getMinutes())}`;
  const sameDay = date.getFullYear() === now.getFullYear()
    && date.getMonth() === now.getMonth()
    && date.getDate() === now.getDate();
  return sameDay ? time : `${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${time}`;
}
