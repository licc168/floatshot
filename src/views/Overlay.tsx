import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Annotator } from "../editor/Annotator";
import { aimOverlay, cancelCapture, commitHistory, commitHistoryRaw, copyAnnotatedRaw, copyCaptureRegion, copyPngBase64, copyPngRaw, currentCapture, isTauri, loadFrozen, ocrPng, onEvent, openRecording, overlayReady, pinAnnotated, pinAnnotatedRgba, pinCaptureRegion, pinHistory, pinLiveRegion, pickSavePath, quickSavePng, rememberCaptureRegion, scrollCapture, setOverlayFollow, showPreviewCardRaw, waitPreviewFrame, writePng, type ShotImage } from "../api";
import { screenCssSize } from "../editor/draw";
import { useI18n } from "../i18n";
import { formatFilename } from "../lib/filename";
import { contains, fromCenter, hexToRgbString, isDragGlitch, normalize, panRect, snapRect, square, type Rect } from "../lib/selection";
import { resolveLiveTargetWindow } from "../lib/pin";
import type { FrozenCapture, ScreenImage, WindowInfo } from "../types";

function overlaySlot(): number {
  const raw = new URLSearchParams(window.location.search).get("slot");
  const slot = raw ? Number(raw) : 0;
  return Number.isFinite(slot) && slot >= 0 ? Math.floor(slot) : 0;
}

function screenOf(capture: FrozenCapture, slot: number): ScreenImage | null {
  const screens = capture.screens ?? [];
  if (screens.length === 0) {
    if (slot !== 0) return null;
    return { x: 0, y: 0, width: capture.width, height: capture.height, path: capture.path, screenX: capture.originX, screenY: capture.originY };
  }
  const found = screens[slot];
  return found?.path ? found : null;
}

function isCursorScreen(capture: FrozenCapture, screen: ScreenImage): boolean {
  return screen.screenX === capture.originX && screen.screenY === capture.originY;
}

function sameWindowRect(win: WindowInfo, rect: Rect): boolean {
  return Math.abs(win.x - rect.x) <= 2
    && Math.abs(win.y - rect.y) <= 2
    && Math.abs(win.width - rect.w) <= 2
    && Math.abs(win.height - rect.h) <= 2;
}

export function Overlay() {
  const { t, settings } = useI18n();
  const [capture, setCapture] = useState<FrozenCapture | null>(null);
  const [image, setImage] = useState<ShotImage | null>(null);
  const [selection, setSelection] = useState<Rect | null>(null);
  const [hover, setHover] = useState(0);
  const [draft, setDraft] = useState<Rect | null>(null);
  const [hoveredWin, setHoveredWin] = useState<WindowInfo | null>(null);
  const [pointerActive, setPointerActive] = useState(false);
  const [loupeVisible, setLoupeVisible] = useState(true);
  const [snapDisabled, setSnapDisabled] = useState(false);
  const [toast, setToast] = useState("");
  const [error, setError] = useState("");
  const stageRef = useRef<HTMLDivElement>(null);
  const stageRectRef = useRef<DOMRect | null>(null);
  const drag = useRef<{ x: number; y: number; moved: boolean; lx: number; ly: number; lastPan: { x: number; y: number } | null } | null>(null);
  const stopDragListen = useRef<(() => void) | null>(null);
  const draftRef = useRef<Rect | null>(null);
  const copying = useRef(false);
  const scrolling = useRef(false);
  const recordingRef = useRef(false);
  const loupeRef = useRef<HTMLCanvasElement>(null);
  const loupeHostRef = useRef<HTMLDivElement>(null);
  const loupeLabelRef = useRef<HTMLSpanElement>(null);
  const crossXRef = useRef<HTMLDivElement>(null);
  const crossYRef = useRef<HTMLDivElement>(null);
  const raf = useRef(0);
  const pendingPoint = useRef<{ x: number; y: number } | null>(null);
  const cursorRef = useRef<{ x: number; y: number; hex: string } | null>(null);
  const sampleRef = useRef<HTMLCanvasElement | null>(null);
  const ownsFollow = useRef(false);
  const aimAt = useRef(0);
  const endDrag = useRef<() => void>(() => {});
  const spaceHeld = useRef(false);
  const altHeld = useRef(false);
  const modHeld = useRef(false);
  const selectedWinRef = useRef<WindowInfo | null>(null);
  const toastTimer = useRef(0);
  const [armed, setArmed] = useState(false);
  const slot = overlaySlot();

  function showToast(message: string) {
    setToast(message);
    window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(""), 1400);
  }

  function updateDraft(next: Rect | null) {
    draftRef.current = next;
    setDraft(next);
  }

  useEffect(() => {
    let dead = false;
    let seen = -1;
    let wave = 0;
    const stops: Array<() => void> = [];
    function dropFrame() {
      wave += 1;
      seen = -1;
      ownsFollow.current = false;
      drag.current = null;
      draftRef.current = null;
      copying.current = false;
      scrolling.current = false;
      recordingRef.current = false;
      cancelAnimationFrame(raf.current);
      raf.current = 0;
      stopDragListen.current?.();
      stopDragListen.current = null;
      setDraft(null);
      cursorRef.current = null;
      setPointerActive(false);
      setHoveredWin(null);
      selectedWinRef.current = null;
      setCapture(null);
      setImage(null);
      setSelection(null);
      setArmed(false);
    }
    async function apply(frozen: FrozenCapture | null, preloaded?: ShotImage | null) {
      if (dead || !frozen) return;
      const generation = frozen.generation ?? 0;
      const token = wave;
      // The cursor screen is shown first. This page also hears that event, and the
      // other displays arrive later with the same generation. Marking it seen before
      // this slot has pixels drops that later show, so the other screen stays blank.
      if (generation < seen) return;
      const screen = screenOf(frozen, slot);
      if (!screen) {
        if (generation === seen) return;
        ownsFollow.current = false;
        setCapture(null);
        setImage(null);
        setSelection(null);
        setArmed(false);
        return;
      }
      if (generation === seen) return;
      seen = generation;
      // The overlay webview is reused; a modifier released while it was hidden
      // never delivers keyup, so start every capture with clean key state.
      spaceHeld.current = false;
      altHeld.current = false;
      modHeld.current = false;
      setSnapDisabled(false);
      drag.current = null;
      draftRef.current = null;
      setDraft(null);
      cursorRef.current = null;
      setPointerActive(false);
      setHoveredWin(null);
      const cursorScreen = isCursorScreen(frozen, screen);
      ownsFollow.current = cursorScreen;
      setArmed(cursorScreen);
      try {
        const loaded = preloaded
          ?? await waitPreviewFrame(slot, generation, 120)
          ?? await loadFrozen(screen.path || frozen.path, screen.width || frozen.width, screen.height || frozen.height);
        if (dead || token !== wave || seen !== generation) return;
        setImage(loaded);
        setError("");
      } catch (reason: unknown) {
        if (dead || token !== wave || seen !== generation) return;
        setImage(null);
        setError(reason instanceof Error ? reason.message : String(reason));
      }
      if (dead || token !== wave || seen !== generation) return;
      const preset = frozen.preset;
      let next: Rect | null = null;
      selectedWinRef.current = null;
      if (preset && cursorScreen) {
        next = { x: Math.max(0, preset.x), y: Math.max(0, preset.y), w: preset.w, h: preset.h };
        const pool = screen.windows ?? frozen.windows ?? [];
        const matched = pool.find((win) => (win.id ?? 0) > 0 && sameWindowRect(win, next!));
        if (matched) selectedWinRef.current = matched;
      }
      setCapture(frozen);
      setSelection(next);
    }
    onEvent<{ armed?: boolean; slot?: number; path?: string; width?: number; height?: number; generation?: number }>("overlay-show", (payload) => {
      if (typeof payload?.slot === "number" && payload.slot !== slot) return;
      if (typeof payload?.armed === "boolean") setArmed(payload.armed);
      const pixels = payload?.path && payload.width && payload.height
        ? waitPreviewFrame(payload.slot ?? slot, payload.generation ?? 0, 400).then((shot) => shot ?? loadFrozen(payload.path!, payload.width!, payload.height!)).catch(() => null)
        : Promise.resolve(null);
      void Promise.all([currentCapture(), pixels]).then(([frozen, loaded]) => {
        if (payload?.generation != null && (frozen?.generation ?? 0) !== payload.generation) {
          void currentCapture().then((next) => {
            if ((next?.generation ?? 0) === payload.generation) void apply(next, loaded);
          });
          return;
        }
        void apply(frozen, loaded);
      });
    }).then((stop) => {
      if (dead) stop();
      else stops.push(stop);
    }).catch(() => undefined);
    onEvent("overlay-hide", () => {
      if (!dead) dropFrame();
    }).then((stop) => {
      if (dead) stop();
      else stops.push(stop);
    }).catch(() => undefined);
    onEvent<boolean | { slot?: number; armed?: boolean }>("overlay-arm", (payload) => {
      const next = typeof payload === "boolean" ? payload : payload?.armed;
      const eventSlot = typeof payload === "object" && payload ? payload.slot : undefined;
      if (typeof eventSlot === "number" && eventSlot !== slot) return;
      if (typeof next !== "boolean") return;
      setArmed(next);
      if (!next) {
        cursorRef.current = null;
        setPointerActive(false);
        setHoveredWin(null);
        endDrag.current();
      }
    }).then((stop) => {
      if (dead) stop();
      else stops.push(stop);
    }).catch(() => undefined);
    currentCapture().then(apply).catch((reason: unknown) => {
      if (!dead) setError(reason instanceof Error ? reason.message : String(reason));
    });
    return () => {
      dead = true;
      stops.forEach((stop) => stop());
      cancelAnimationFrame(raf.current);
      stopDragListen.current?.();
    };
  }, []);

  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;
    const syncRect = () => {
      stageRectRef.current = stage.getBoundingClientRect();
    };
    syncRect();
    const observer = new ResizeObserver(syncRect);
    observer.observe(stage);
    return () => observer.disconnect();
  }, [capture, image, selection]);

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.code === "Space") spaceHeld.current = true;
      if (event.key === "Alt") altHeld.current = true;
      if (event.key === "Control" || event.key === "Meta") {
        modHeld.current = true;
        setSnapDisabled(true);
      }
      const target = event.target as HTMLElement | null;
      if (target && (target.tagName === "TEXTAREA" || target.tagName === "INPUT")) return;
      if (event.key === "Escape" && !event.repeat) {
        event.preventDefault();
        void cancelCapture();
        return;
      }
      if (selection || !image) return;
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "a") {
        event.preventDefault();
        setSelection({ x: 0, y: 0, w: image.naturalWidth, h: image.naturalHeight });
        return;
      }
      if (!event.ctrlKey && !event.metaKey && !event.altKey) {
        const lower = event.key.toLowerCase();
        if (lower === "l") {
          event.preventDefault();
          setLoupeVisible((value) => !value);
          return;
        }
        if (lower === "c" && cursorRef.current) {
          event.preventDefault();
          const value = event.shiftKey ? hexToRgbString(cursorRef.current.hex) : cursorRef.current.hex.toUpperCase();
          void navigator.clipboard.writeText(value).catch(() => undefined);
          showToast(`${t("colorCopied")} ${value}`);
        }
      }
    }
    function onKeyUp(event: KeyboardEvent) {
      if (event.code === "Space") {
        spaceHeld.current = false;
        if (drag.current) drag.current.lastPan = null;
      }
      if (event.key === "Alt") altHeld.current = false;
      if (event.key === "Control" || event.key === "Meta") {
        modHeld.current = false;
        setSnapDisabled(false);
      }
    }
    function onBlur() {
      spaceHeld.current = false;
      altHeld.current = false;
      modHeld.current = false;
      setSnapDisabled(false);
    }
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    window.addEventListener("blur", onBlur);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("blur", onBlur);
      window.clearTimeout(toastTimer.current);
    };
  }, [selection, image]);

  const picking = selection == null;
  useEffect(() => {
    if (!capture) return;
    if (ownsFollow.current) void setOverlayFollow(picking);
    else if (!picking) void setOverlayFollow(false);
  }, [capture, picking]);

  useEffect(() => {
    if (!capture || (!image && !error)) return;
    const screen = screenOf(capture, slot);
    void overlayReady(capture.generation ?? 0, screen ? isCursorScreen(capture, screen) : false);
  }, [capture, image, error]);

  function stageBounds(): DOMRect | null {
    const stage = stageRef.current;
    if (!stage) return null;
    if (!stageRectRef.current) stageRectRef.current = stage.getBoundingClientRect();
    return stageRectRef.current;
  }

  function toImage(event: { clientX: number; clientY: number }) {
    const rect = stageBounds();
    if (!rect || !image || rect.width <= 0 || rect.height <= 0) return { x: 0, y: 0 };
    return {
      x: ((event.clientX - rect.left) / rect.width) * image.naturalWidth,
      y: ((event.clientY - rect.top) / rect.height) * image.naturalHeight,
    };
  }

  function windowsAt(x: number, y: number): WindowInfo[] {
    if (!capture) return [];
    const screen = screenOf(capture, slot);
    if (!screen) return [];
    const source = screen.windows != null
      ? screen.windows
      : capture.windows.map((item) => ({ ...item, x: item.x - screen.x, y: item.y - screen.y }));
    return source
      .filter((item) => x >= item.x && y >= item.y && x <= item.x + item.width && y <= item.y + item.height)
      .sort((a, b) => a.z - b.z);
  }

  function windowUnder(x: number, y: number, hoverIndex = hover): WindowInfo | null {
    const windows = windowsAt(x, y);
    if (!windows.length) return null;
    const index = ((hoverIndex % windows.length) + windows.length) % windows.length;
    return windows[index] ?? null;
  }

  function sampleHex(point: { x: number; y: number }) {
    if (!image) return "#000000";
    const x = Math.min(image.naturalWidth - 1, Math.max(0, Math.round(point.x)));
    const y = Math.min(image.naturalHeight - 1, Math.max(0, Math.round(point.y)));
    // Binary captures carry the raw RGBA buffer: read the pixel directly instead
    // of stalling the GPU with a per-frame 1x1 drawImage + getImageData.
    if (image.pixels) {
      const at = (y * image.naturalWidth + x) * 4;
      const data = image.pixels;
      return `#${[data[at], data[at + 1], data[at + 2]].map((value) => value.toString(16).padStart(2, "0")).join("")}`;
    }
    const canvas = sampleRef.current ?? document.createElement("canvas");
    sampleRef.current = canvas;
    canvas.width = 1;
    canvas.height = 1;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    if (!ctx) return "#000000";
    ctx.drawImage(image, x, y, 1, 1, 0, 0, 1, 1);
    const pixel = ctx.getImageData(0, 0, 1, 1).data;
    return `#${[pixel[0], pixel[1], pixel[2]].map((value) => value.toString(16).padStart(2, "0")).join("")}`;
  }

  function paintLoupe(point: { x: number; y: number }, hoverIndex = hover) {
    if (!image) return;
    const hex = sampleHex(point);
    cursorRef.current = { ...point, hex };
    if (!pointerActive) setPointerActive(true);
    const bounds = stageBounds();
    if (bounds && bounds.width > 0 && bounds.height > 0) {
      const px = (point.x / image.naturalWidth) * bounds.width;
      const py = (point.y / image.naturalHeight) * bounds.height;
      if (crossXRef.current) crossXRef.current.style.transform = `translate3d(0, ${py}px, 0)`;
      if (crossYRef.current) crossYRef.current.style.transform = `translate3d(${px}px, 0, 0)`;
      if (loupeHostRef.current) {
        const boxW = 132;
        const boxH = 148;
        let lx = px + 18;
        let ly = py + 18;
        if (lx + boxW > bounds.width - 8) lx = px - boxW - 18;
        if (ly + boxH > bounds.height - 8) ly = py - boxH - 18;
        loupeHostRef.current.style.transform = `translate3d(${Math.max(8, lx)}px, ${Math.max(8, ly)}px, 0)`;
      }
    }
    if (loupeLabelRef.current) {
      loupeLabelRef.current.textContent = `${Math.round(point.x)}, ${Math.round(point.y)}  ${hex.toUpperCase()}`;
    }
    const loupe = loupeRef.current;
    const ctx = loupe?.getContext("2d");
    if (ctx) {
      const cells = 15;
      const cell = 8;
      const size = cells * cell;
      ctx.imageSmoothingEnabled = false;
      ctx.clearRect(0, 0, size, size);
      ctx.drawImage(image, Math.round(point.x) - 7, Math.round(point.y) - 7, cells, cells, 0, 0, size, size);
      ctx.strokeStyle = "rgba(255, 255, 255, 0.28)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let index = 1; index < cells; index += 1) {
        ctx.moveTo(index * cell + 0.5, 0);
        ctx.lineTo(index * cell + 0.5, size);
        ctx.moveTo(0, index * cell + 0.5);
        ctx.lineTo(size, index * cell + 0.5);
      }
      ctx.stroke();
      ctx.strokeStyle = "#3ddc97";
      ctx.lineWidth = 2;
      ctx.strokeRect(7 * cell + 1, 7 * cell + 1, cell - 2, cell - 2);
    }
    const nextWin = modHeld.current ? null : windowUnder(point.x, point.y, hoverIndex);
    setHoveredWin((prev) => {
      if (prev === nextWin) return prev;
      if (prev && nextWin && prev.x === nextWin.x && prev.y === nextWin.y && prev.width === nextWin.width && prev.height === nextWin.height && prev.title === nextWin.title) {
        return prev;
      }
      return nextWin;
    });
  }

  if (!capture || !image) {
    return <div className={armed ? "overlay-root armed" : "overlay-root"}>{error && <p className="overlay-hint">{error}</p>}</div>;
  }

  const found = screenOf(capture, slot);
  if (!found) {
    return <div className="overlay-root" />;
  }
  const screen = found;
  const active = snapDisabled ? null : hoveredWin;
  const live = draft;
  const shot = image;

  function rememberRegion(region: Rect) {
    void rememberCaptureRegion(
      screen.screenX,
      screen.screenY,
      Math.max(0, Math.round(region.x)),
      Math.max(0, Math.round(region.y)),
      Math.max(1, Math.round(region.w)),
      Math.max(1, Math.round(region.h)),
    );
  }

  async function finishPin(region: Rect): Promise<boolean> {
    if (!isTauri()) return false;
    rememberRegion(region);
    const x = Math.max(0, Math.round(region.x));
    const y = Math.max(0, Math.round(region.y));
    const w = Math.max(1, Math.round(Math.min(region.w, shot.naturalWidth - x)));
    const h = Math.max(1, Math.round(Math.min(region.h, shot.naturalHeight - y)));
    try {
      await pinCaptureRegion(
        screen.x + x,
        screen.y + y,
        w,
        h,
        screen.screenX,
        screen.screenY,
        x,
        y,
        shot.naturalWidth,
        shot.naturalHeight,
        screen.pointWidth || shot.naturalWidth,
        screen.pointHeight || shot.naturalHeight,
      );
      await cancelCapture();
      return true;
    } catch (reason: unknown) {
      setError(reason instanceof Error ? reason.message : String(reason));
      return false;
    }
  }

  async function finishLivePin(region: Rect): Promise<boolean> {
    if (!isTauri()) return false;
    rememberRegion(region);
    const x = Math.max(0, Math.round(region.x));
    const y = Math.max(0, Math.round(region.y));
    const w = Math.max(1, Math.round(Math.min(region.w, shot.naturalWidth - x)));
    const h = Math.max(1, Math.round(Math.min(region.h, shot.naturalHeight - y)));
    const pool = screen.windows != null
      ? screen.windows
      : (capture?.windows ?? []).map((item) => ({ ...item, x: item.x - screen.x, y: item.y - screen.y }));
    const resolved = resolveLiveTargetWindow(
      { x, y, w, h },
      { w: shot.naturalWidth, h: shot.naturalHeight },
      pool,
      selectedWinRef.current,
    );
    try {
      await pinLiveRegion({
        x: screen.x + x,
        y: screen.y + y,
        width: w,
        height: h,
        screenX: screen.screenX,
        screenY: screen.screenY,
        localX: x,
        localY: y,
        bitmapW: shot.naturalWidth,
        bitmapH: shot.naturalHeight,
        pointW: screen.pointWidth || shot.naturalWidth,
        pointH: screen.pointHeight || shot.naturalHeight,
        windowId: resolved?.window.id,
        windowTitle: resolved?.window.title || undefined,
        windowCropX: resolved?.crop?.x,
        windowCropY: resolved?.crop?.y,
        windowCropW: resolved?.crop?.w,
        windowCropH: resolved?.crop?.h,
      });
      await cancelCapture();
      return true;
    } catch (reason: unknown) {
      setError(reason instanceof Error ? reason.message : String(reason));
      return false;
    }
  }

  async function finishCopy(region: Rect): Promise<boolean> {
    if (copying.current) return false;
    copying.current = true;
    rememberRegion(region);
    const x = Math.max(0, Math.round(region.x));
    const y = Math.max(0, Math.round(region.y));
    const w = Math.max(1, Math.round(Math.min(region.w, shot.naturalWidth - x)));
    const h = Math.max(1, Math.round(Math.min(region.h, shot.naturalHeight - y)));
    try {
      if (isTauri()) {
        await copyCaptureRegion(screen.x + x, screen.y + y, w, h);
      } else {
        const canvas = document.createElement("canvas");
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext("2d");
        if (!ctx) throw new Error("canvas");
        ctx.drawImage(shot, x, y, w, h, 0, 0, w, h);
        const png = canvas.toDataURL("image/png").split(",")[1] ?? "";
        await commitHistory({
          pngBase64: png,
          basePngBase64: png,
          document: "[]",
          ocrText: "",
          width: w,
          height: h,
          name: "自动复制",
        });
        try {
          await copyPngBase64(png);
        } catch {
          // The browser can refuse clipboard writes. The history item is already stored.
        }
      }
      await cancelCapture();
      return true;
    } catch (reason: unknown) {
      setError(reason instanceof Error ? reason.message : String(reason));
      return false;
    } finally {
      copying.current = false;
    }
  }

  function commitDrag(modifiers?: { ctrlOrMeta?: boolean; alt?: boolean }) {
    if (!drag.current) return;
    stopDragListen.current?.();
    stopDragListen.current = null;
    cancelAnimationFrame(raf.current);
    raf.current = 0;
    const region = draftRef.current;
    const moved = drag.current.moved;
    const start = { x: drag.current.x, y: drag.current.y };
    drag.current = null;
    const copyMode = capture?.mode === "copy";
    // Read modifiers from the pointer event only; sticky key refs can go stale.
    const wantDirectCopy = copyMode ? !modifiers?.alt : Boolean(modifiers?.ctrlOrMeta);
    if (moved && region && region.w > 4 && region.h > 4) {
      selectedWinRef.current = null;
      const next = snapRect(region, { x: 0, y: 0, w: shot.naturalWidth, h: shot.naturalHeight });
      if (wantDirectCopy) void finishCopy(next);
      else setSelection(next);
      return;
    }
    updateDraft(null);
    if (modifiers?.ctrlOrMeta) {
      void setOverlayFollow(true);
      return;
    }
    const target = windowUnder(start.x, start.y);
    if (!target) {
      void setOverlayFollow(true);
      return;
    }
    selectedWinRef.current = target;
    const next = { x: target.x, y: target.y, w: target.width, h: target.height };
    if (wantDirectCopy) void finishCopy(next);
    else setSelection(next);
  }
  endDrag.current = commitDrag;

  function trackDrag(start: { x: number; y: number }) {
    void setOverlayFollow(false);
    const bounds = { x: 0, y: 0, w: shot.naturalWidth, h: shot.naturalHeight };
    const onMove = (event: PointerEvent) => {
      const current = drag.current;
      if (!current || (event.buttons & 1) === 0) return;
      const raw = toImage(event);
      if (isDragGlitch(raw, { x: current.lx, y: current.ly }, bounds)) return;
      const point = {
        x: Math.min(bounds.w, Math.max(0, Math.round(raw.x))),
        y: Math.min(bounds.h, Math.max(0, Math.round(raw.y))),
      };
      if (Math.hypot(point.x - current.x, point.y - current.y) > 3) current.moved = true;
      current.lx = point.x;
      current.ly = point.y;
      if (spaceHeld.current) {
        current.moved = true;
        if (current.lastPan && draftRef.current && draftRef.current.w >= 1 && draftRef.current.h >= 1) {
          const panned = panRect(draftRef.current, point.x - current.lastPan.x, point.y - current.lastPan.y, bounds);
          current.x += panned.actualDx;
          current.y += panned.actualDy;
          draftRef.current = snapRect(panned.rect, bounds);
        }
        current.lastPan = point;
      } else {
        current.lastPan = null;
        const rect = event.altKey
          ? fromCenter(current.x, current.y, point.x, point.y, event.shiftKey)
          : (event.shiftKey ? square(current.x, current.y, point.x, point.y) : normalize(current.x, current.y, point.x, point.y));
        draftRef.current = snapRect(rect, bounds);
      }
      if (raf.current) return;
      raf.current = requestAnimationFrame(() => {
        raf.current = 0;
        if (drag.current) updateDraft(draftRef.current);
      });
    };
    const onUp = (event: PointerEvent) => commitDrag({ ctrlOrMeta: event.ctrlKey || event.metaKey, alt: event.altKey });
    stopDragListen.current?.();
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);
    stopDragListen.current = () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
    };
    drag.current = { x: start.x, y: start.y, lx: start.x, ly: start.y, moved: false, lastPan: null };
  }

  function aimHere() {
    setArmed(true);
    const now = Date.now();
    if (now - aimAt.current < 80) return;
    aimAt.current = now;
    void aimOverlay(screen.screenX, screen.screenY);
  }

  return (
    <div
      className={["overlay-root", armed ? "armed" : "", selection || draft ? "framed" : ""].filter(Boolean).join(" ")}
      onPointerEnter={() => {
        if (drag.current || selection) return;
        aimHere();
      }}
      onPointerLeave={(event) => {
        // A synthesized mouseleave fires when focus hops to the other display,
        // often while the pointer is still inside this one. Do not dim it here;
        // the screen under the cursor is armed by aimOverlay / overlay-arm.
        const bounds = event.currentTarget.getBoundingClientRect();
        const inside =
          event.clientX >= bounds.left &&
          event.clientX <= bounds.right &&
          event.clientY >= bounds.top &&
          event.clientY <= bounds.bottom;
        if (inside) return;
        cursorRef.current = null;
        setPointerActive(false);
        setHoveredWin(null);
        commitDrag();
      }}
    >
      <FrozenShot image={image} />
      {!armed && <div className="screen-dim" />}
      {selection ? (
        <Annotator
          image={image}
          selection={selection}
          onSelectionChange={setSelection}
          onResetSelection={() => { selectedWinRef.current = null; setSelection(null); updateDraft(null); }}
          editableSelection
          mode="capture"
          desktop
          onClose={() => { void cancelCapture(); }}
          onScroll={() => {
            if (scrolling.current) return;
            scrolling.current = true;
            void scrollCapture({
              screenX: screen.screenX,
              screenY: screen.screenY,
              screenW: screen.pointWidth || image.naturalWidth,
              screenH: screen.pointHeight || image.naturalHeight,
              x: Math.round(selection.x),
              y: Math.round(selection.y),
              width: Math.round(selection.w),
              height: Math.round(selection.h),
              imageW: image.naturalWidth,
              imageH: image.naturalHeight,
              pointW: screen.pointWidth || image.naturalWidth,
              pointH: screen.pointHeight || image.naturalHeight,
            })
              .catch((reason: unknown) => {
                const message = reason instanceof Error ? reason.message : String(reason);
                if (message.includes("已取消")) return;
                setError(message);
              })
              .finally(() => {
                scrolling.current = false;
              });
          }}
          onPlainCopy={(region) => finishCopy(region)}
          onPlainPin={(region) => finishPin(region)}
          onLivePin={(region) => finishLivePin(region)}
          onAnnotatedPin={async (pixels, width, height, region, layers) => {
            const x = Math.max(0, Math.round(region.x));
            const y = Math.max(0, Math.round(region.y));
            const rw = Math.max(1, Math.round(region.w));
            const rh = Math.max(1, Math.round(region.h));
            const placeW = width !== rw || height !== rh ? width : rw;
            const placeH = width !== rw || height !== rh ? height : rh;
            try {
              const id = await pinAnnotatedRgba(pixels, width, height, {
                x: screen.x + x,
                y: screen.y + y,
                width: placeW,
                height: placeH,
                screenX: screen.screenX,
                screenY: screen.screenY,
                localX: x,
                localY: y,
                bitmapW: image.naturalWidth,
                bitmapH: image.naturalHeight,
                pointW: screen.pointWidth || image.naturalWidth,
                pointH: screen.pointHeight || image.naturalHeight,
              });
              if (id) void pinHistory(id, JSON.stringify(layers));
              await cancelCapture();
              return true;
            } catch {
              return false;
            }
          }}
          onRecord={() => {
            if (recordingRef.current) return;
            recordingRef.current = true;
            const pool = screen.windows != null
              ? screen.windows
              : (capture?.windows ?? []).map((item) => ({ ...item, x: item.x - screen.x, y: item.y - screen.y }));
            const resolved = resolveLiveTargetWindow(
              { x: Math.round(selection.x), y: Math.round(selection.y), w: Math.round(selection.w), h: Math.round(selection.h) },
              { w: image.naturalWidth, h: image.naturalHeight },
              pool,
              selectedWinRef.current,
            );
            void openRecording(
              screen.screenX,
              screen.screenY,
              selection.x,
              selection.y,
              selection.w,
              selection.h,
              image.naturalWidth,
              image.naturalHeight,
              screen.pointWidth || image.naturalWidth,
              screen.pointHeight || image.naturalHeight,
              resolved ? {
                windowId: resolved.window.id,
                windowTitle: resolved.window.title || undefined,
                windowCropX: resolved.crop?.x,
                windowCropY: resolved.crop?.y,
                windowCropW: resolved.crop?.w,
                windowCropH: resolved.crop?.h,
              } : undefined,
            ).catch((reason: unknown) => {
              setError(reason instanceof Error ? reason.message : String(reason));
            }).finally(() => {
              recordingRef.current = false;
            });
          }}
          onAction={async (action, png, base, layers, pngBytes, baseBytes, recognized) => {
            if (action === "copy" || action === "save" || action === "pin") {
              rememberRegion(selection);
            }
            if (action === "copy" && isTauri()) {
              await copyAnnotatedRaw(png, JSON.stringify(layers), pngBytes, baseBytes);
              if (settings.previewCard) {
                await showPreviewCardRaw(pngBytes, {
                  action: "copy",
                  width: Math.round(selection.w),
                  height: Math.round(selection.h),
                  document: JSON.stringify(layers),
                });
              }
              await cancelCapture();
              return "";
            }
            let ocrText = "";
            if (action === "ocr") ocrText = recognized?.trim() || await ocrPng(pngBytes);
            if (action === "pin") {
              await pinAnnotated(
                png,
                base,
                JSON.stringify(layers),
                screen.screenX,
                screen.screenY,
                selection.x,
                selection.y,
                selection.w,
                selection.h,
                image.naturalWidth,
                image.naturalHeight,
                screen.pointWidth || image.naturalWidth,
                screen.pointHeight || image.naturalHeight,
              );
              await cancelCapture();
              return "";
            }
            const item = await commitHistoryRaw({
              pngBase64: png,
              basePngBase64: base,
              document: JSON.stringify(layers),
              ocrText,
              width: Math.round(selection.w),
              height: Math.round(selection.h),
              name: "",
            }, pngBytes, baseBytes);
            if (action === "copy") {
              await copyPngRaw(png, pngBytes);
              if (settings.previewCard && isTauri()) {
                await showPreviewCardRaw(pngBytes, {
                  action: "copy",
                  width: Math.round(selection.w),
                  height: Math.round(selection.h),
                  id: item.id,
                  document: JSON.stringify(layers),
                });
              }
            }
            if (action === "save") {
              const filename = formatFilename(settings.filenameTemplate, {
                width: Math.round(selection.w),
                height: Math.round(selection.h),
              });
              let savedDest: string | null = null;
              if (settings.quickSave && settings.saveDir.trim() && isTauri()) {
                savedDest = await quickSavePng(pngBytes, filename);
              } else {
                const dest = await pickSavePath(filename);
                if (dest) {
                  await writePng(pngBytes, dest);
                  savedDest = dest;
                }
              }
              if (savedDest && settings.previewCard && isTauri()) {
                await showPreviewCardRaw(pngBytes, {
                  action: "save",
                  width: Math.round(selection.w),
                  height: Math.round(selection.h),
                  id: item.id,
                  savedPath: savedDest,
                  document: JSON.stringify(layers),
                });
              }
              if (!savedDest) return ocrText;
            }
            if (action !== "ocr") await cancelCapture();
            return ocrText;
          }}
        />
      ) : (
      <div
        className="stage idle"
        ref={stageRef}
        style={{ width: "100%", height: "100%" }}
        onContextMenu={(event) => {
          event.preventDefault();
          void cancelCapture();
        }}
        onPointerDown={(event) => {
          if (event.button === 2) {
            event.preventDefault();
            void cancelCapture();
            return;
          }
          if (event.button !== 0) return;
          event.preventDefault();
          event.currentTarget.focus();
          aimHere();
          const point = toImage(event);
          const start = {
            x: Math.min(shot.naturalWidth, Math.max(0, Math.round(point.x))),
            y: Math.min(shot.naturalHeight, Math.max(0, Math.round(point.y))),
          };
          trackDrag(start);
          updateDraft(normalize(start.x, start.y, start.x, start.y));
        }}
        onPointerMove={(event) => {
          const mod = event.ctrlKey || event.metaKey;
          if (mod !== modHeld.current) {
            modHeld.current = mod;
            setSnapDisabled(mod);
          }
          if (drag.current) return;
          if (!armed) aimHere();
          const point = toImage(event);
          pendingPoint.current = point;
          if (raf.current) return;
          raf.current = requestAnimationFrame(() => {
            raf.current = 0;
            if (!drag.current && pendingPoint.current) paintLoupe(pendingPoint.current);
          });
        }}
        onPointerUp={(event) => commitDrag({ ctrlOrMeta: event.ctrlKey || event.metaKey, alt: event.altKey })}
        onPointerCancel={() => commitDrag()}
        onWheel={(event) => {
          if (!drag.current && !modHeld.current) {
            const nextHover = hover + (event.deltaY > 0 ? 1 : -1);
            setHover(nextHover);
            if (cursorRef.current) {
              setHoveredWin(windowUnder(cursorRef.current.x, cursorRef.current.y, nextHover));
            }
          }
        }}
        tabIndex={0}
      >
        {live && contains({ x: 0, y: 0, w: image.naturalWidth, h: image.naturalHeight }, live.x, live.y) && (
          <>
            <Shade box={boxStyle(live, image, stageBounds())} />
            <div className="hole" style={boxStyle(live, image, stageBounds())} />
            <div className="size-label" style={{ left: boxStyle(live, image, stageBounds()).left, top: Math.max(8, boxStyle(live, image, stageBounds()).top - 28) }}>
              {Math.round(live.w)} × {Math.round(live.h)}
            </div>
          </>
        )}
        {!live && active && (
          <div className="window-hover" style={boxStyle({ x: active.x, y: active.y, w: active.width, h: active.height }, image, stageBounds())}>
            {active.title && <em>{active.title}</em>}
          </div>
        )}
        {pointerActive && !draft && (
          <>
            <div ref={crossXRef} className="crosshair x" />
            <div ref={crossYRef} className="crosshair y" />
            <div ref={loupeHostRef} className="loupe" hidden={!loupeVisible}>
              <canvas ref={loupeRef} width={120} height={120} />
              <span ref={loupeLabelRef} />
            </div>
          </>
        )}
      </div>
      )}
      {toast && <p className="overlay-hint toast">{toast}</p>}
      {error
        ? <p className="overlay-hint error">{error}</p>
        : !selection && !draft && armed && <p className="overlay-hint">{capture.mode === "copy" ? t("hintCopy") : t("hintPick")}</p>}
    </div>
  );
}

function Shade({ box }: { box: { left: number; top: number; width: number; height: number } }) {
  if (box.width < 1 || box.height < 1) return null;
  return (
    <>
      <div className="shade top" style={{ height: Math.max(0, box.top) }} />
      <div className="shade left" style={{ top: box.top, width: Math.max(0, box.left), height: box.height }} />
      <div className="shade right" style={{ top: box.top, left: box.left + box.width, height: box.height }} />
      <div className="shade bottom" style={{ top: box.top + box.height }} />
    </>
  );
}

function FrozenShot({ image }: { image: ShotImage }) {
  const host = useRef<HTMLDivElement>(null);
  const [, setDpr] = useState(() => window.devicePixelRatio);
  useEffect(() => {
    const onResize = () => setDpr(window.devicePixelRatio);
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);
  const size = screenCssSize(image.naturalWidth, image.naturalHeight, window.devicePixelRatio);
  useLayoutEffect(() => {
    const node = host.current;
    if (!node || !(image instanceof HTMLCanvasElement)) return;
    image.className = "frozen-screen";
    image.style.width = `${size.width}px`;
    image.style.height = `${size.height}px`;
    if (image.parentElement !== node) node.replaceChildren(image);
  }, [image, size.width, size.height]);
  if (image instanceof HTMLCanvasElement) return <div className="frozen-host" ref={host} />;
  return <img className="frozen-screen" src={image.src} alt="" draggable={false} style={{ width: size.width, height: size.height }} />;
}

function boxStyle(rect: Rect, image: ShotImage, bounds: DOMRect | null) {
  if (!bounds || bounds.width <= 0 || bounds.height <= 0) return { left: rect.x, top: rect.y, width: rect.w, height: rect.h };
  const sx = bounds.width / image.naturalWidth;
  const sy = bounds.height / image.naturalHeight;
  return { left: rect.x * sx, top: rect.y * sy, width: rect.w * sx, height: rect.h * sy };
}

