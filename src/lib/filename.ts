const DEFAULT_TEMPLATE = "Shotlet_{datetime}_{width}x{height}";

function pad2(value: number): string {
  return String(value).padStart(2, "0");
}

/**
 * Formats a screenshot filename from a template supporting:
 * `{date}`, `{time}`, `{datetime}`, `{width}`, `{height}`.
 * Sanitizes reserved path characters and guarantees a single `.png` suffix.
 */
export function formatFilename(
  template: string | undefined,
  opts: { width: number; height: number; now?: Date },
): string {
  const now = opts.now ?? new Date();
  const date = `${now.getFullYear()}-${pad2(now.getMonth() + 1)}-${pad2(now.getDate())}`;
  const time = `${pad2(now.getHours())}-${pad2(now.getMinutes())}-${pad2(now.getSeconds())}`;
  const datetime = `${date}_${time}`;
  const w = Math.max(1, Math.round(opts.width));
  const h = Math.max(1, Math.round(opts.height));
  const raw = (template ?? "").trim() || DEFAULT_TEMPLATE;
  const replaced = raw
    .replace(/\{datetime\}/g, datetime)
    .replace(/\{date\}/g, date)
    .replace(/\{time\}/g, time)
    .replace(/\{width\}/g, String(w))
    .replace(/\{height\}/g, String(h));
  const sanitized = replaced
    .replace(/[<>:"/\\|?*\x00-\x1f]/g, "_")
    .replace(/\.+$/g, "")
    .trim();
  const base = (sanitized || `Shotlet_${datetime}_${w}x${h}`).replace(/\.png$/i, "");
  return `${base}.png`;
}
