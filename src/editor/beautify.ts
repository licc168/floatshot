export type BeautifyBackground =
  | "transparent"
  | "sonomaSunset"
  | "auroraMist"
  | "midnightOcean"
  | "inkSlate"
  | "warmSand";

export type BeautifyConfig = {
  enabled: boolean;
  background: BeautifyBackground;
  showHeader: boolean;
  darkHeader: boolean;
  shadow: boolean;
  cornerRadius: number;
  padding: number;
};

export const BEAUTIFY_HEADER_HEIGHT = 28;

export const BEAUTIFY_BACKGROUNDS: Array<{
  id: BeautifyBackground;
  stops: string[];
}> = [
  { id: "transparent", stops: [] },
  { id: "sonomaSunset", stops: ["#ff6b6b", "#ff9f43", "#5f27cd"] },
  { id: "auroraMist", stops: ["#4facfe", "#00f2fe", "#43e97b"] },
  { id: "midnightOcean", stops: ["#1e3c72", "#2a5298", "#6b73ff"] },
  { id: "inkSlate", stops: ["#232526", "#414345"] },
  { id: "warmSand", stops: ["#f6d365", "#fda085"] },
];

export const BEAUTIFY_PADDING_RANGE = { min: 0, max: 80, step: 2 } as const;
export const BEAUTIFY_RADIUS_RANGE = { min: 0, max: 32, step: 1 } as const;

export const DEFAULT_BEAUTIFY: BeautifyConfig = {
  enabled: false,
  background: "midnightOcean",
  showHeader: true,
  darkHeader: false,
  shadow: true,
  cornerRadius: 12,
  padding: 16,
};

export function parseBeautifyConfig(raw?: string): BeautifyConfig {
  if (!raw || !raw.trim()) return { ...DEFAULT_BEAUTIFY };
  try {
    const parsed = JSON.parse(raw) as Partial<BeautifyConfig>;
    const validBg = BEAUTIFY_BACKGROUNDS.some((item) => item.id === parsed.background);
    return {
      enabled: Boolean(parsed.enabled),
      background: validBg ? parsed.background! : DEFAULT_BEAUTIFY.background,
      showHeader: typeof parsed.showHeader === "boolean" ? parsed.showHeader : DEFAULT_BEAUTIFY.showHeader,
      darkHeader: typeof parsed.darkHeader === "boolean" ? parsed.darkHeader : DEFAULT_BEAUTIFY.darkHeader,
      shadow: typeof parsed.shadow === "boolean" ? parsed.shadow : DEFAULT_BEAUTIFY.shadow,
      cornerRadius: typeof parsed.cornerRadius === "number" && Number.isFinite(parsed.cornerRadius)
        ? Math.max(0, parsed.cornerRadius)
        : DEFAULT_BEAUTIFY.cornerRadius,
      padding: typeof parsed.padding === "number" && Number.isFinite(parsed.padding)
        ? Math.max(0, parsed.padding)
        : DEFAULT_BEAUTIFY.padding,
    };
  } catch {
    return { ...DEFAULT_BEAUTIFY };
  }
}

export function beautifyMetrics(selW: number, selH: number, config: BeautifyConfig, scale = 1) {
  const headerH = config.enabled && config.showHeader ? Math.round(BEAUTIFY_HEADER_HEIGHT * scale) : 0;
  const padding = config.enabled ? Math.round(Math.max(0, config.padding) * scale) : 0;
  const cardW = Math.max(1, Math.round(selW));
  const cardH = Math.max(1, Math.round(selH + headerH));
  const corner = config.enabled
    ? Math.max(0, Math.min(config.cornerRadius * scale, Math.min(cardW, cardH) * 0.5))
    : 0;
  return {
    padding,
    headerH,
    corner,
    cardX: padding,
    cardY: padding,
    cardW,
    cardH,
    contentX: padding,
    contentY: padding + headerH,
    totalW: Math.max(1, Math.round(cardW + padding * 2)),
    totalH: Math.max(1, Math.round(cardH + padding * 2)),
  };
}

export function beautifyBackgroundCss(background: BeautifyBackground): string {
  const found = BEAUTIFY_BACKGROUNDS.find((item) => item.id === background);
  if (!found || found.stops.length < 2) {
    return "repeating-conic-gradient(rgba(225,225,225,0.85) 0% 25%, rgba(190,190,190,0.85) 0% 50%) 0 0 / 16px 16px";
  }
  return `linear-gradient(135deg, ${found.stops.join(", ")})`;
}

export function traceRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  const radius = Math.max(0, Math.min(r, w * 0.5, h * 0.5));
  ctx.beginPath();
  if (radius <= 0.1) {
    ctx.rect(x, y, w, h);
    return;
  }
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.arcTo(x + w, y, x + w, y + radius, radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.arcTo(x + w, y + h, x + w - radius, y + h, radius);
  ctx.lineTo(x + radius, y + h);
  ctx.arcTo(x, y + h, x, y + h - radius, radius);
  ctx.lineTo(x, y + radius);
  ctx.arcTo(x, y, x + radius, y, radius);
  ctx.closePath();
}

export function renderBeautifyCanvas(
  ctx: CanvasRenderingContext2D,
  content: HTMLCanvasElement,
  config: BeautifyConfig,
  scale = 1,
) {
  const m = beautifyMetrics(content.width, content.height, config, scale);
  ctx.canvas.width = m.totalW;
  ctx.canvas.height = m.totalH;
  ctx.clearRect(0, 0, m.totalW, m.totalH);

  const preset = BEAUTIFY_BACKGROUNDS.find((item) => item.id === config.background);
  if (m.padding > 0 && preset && preset.stops.length >= 2) {
    const grad = ctx.createLinearGradient(0, 0, m.totalW, m.totalH);
    preset.stops.forEach((stop, index) => {
      grad.addColorStop(index / Math.max(1, preset.stops.length - 1), stop);
    });
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, m.totalW, m.totalH);
  }

  if (config.shadow && m.padding > 0) {
    ctx.save();
    ctx.shadowColor = "rgba(0, 0, 0, 0.34)";
    ctx.shadowBlur = 32 * scale;
    ctx.shadowOffsetX = 0;
    ctx.shadowOffsetY = 12 * scale;
    ctx.fillStyle = "rgba(0, 0, 0, 1)";
    traceRoundedRect(ctx, m.cardX, m.cardY, m.cardW, m.cardH, m.corner);
    ctx.fill();
    ctx.restore();
  }

  ctx.save();
  traceRoundedRect(ctx, m.cardX, m.cardY, m.cardW, m.cardH, m.corner);
  ctx.clip();

  if (m.headerH > 0) {
    ctx.fillStyle = config.darkHeader ? "#2a2b2f" : "#f5f5f7";
    ctx.fillRect(m.cardX, m.cardY, m.cardW, m.headerH);
    ctx.fillStyle = config.darkHeader ? "rgba(255,255,255,0.08)" : "rgba(0,0,0,0.08)";
    ctx.fillRect(m.cardX, m.cardY + m.headerH - Math.max(1, scale * 0.8), m.cardW, Math.max(1, scale * 0.8));

    const dots = ["#ff5f57", "#febc2e", "#28c840"];
    const dotY = m.cardY + m.headerH * 0.5;
    const dotR = 6 * scale;
    dots.forEach((dotColor, index) => {
      const dotX = m.cardX + (18 + index * 20) * scale;
      ctx.beginPath();
      ctx.fillStyle = dotColor;
      ctx.arc(dotX, dotY, dotR, 0, Math.PI * 2);
      ctx.fill();
    });
  }

  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(content, m.contentX, m.contentY);
  ctx.restore();

  ctx.save();
  const inset = 0.5;
  traceRoundedRect(ctx, m.cardX + inset, m.cardY + inset, m.cardW - inset * 2, m.cardH - inset * 2, Math.max(0, m.corner - inset));
  ctx.strokeStyle = config.darkHeader ? "rgba(0, 0, 0, 0.35)" : "rgba(0, 0, 0, 0.14)";
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.restore();
}
