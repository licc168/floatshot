import { getCurrentWindow } from "@tauri-apps/api/window";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import { closeAllPins, copyPin, editPin, fetchPixels, isTauri, listOpenWindows, loadImage, onEvent, onLiveBufferFrame, paintPixels, pickSavePath, pinLiveInfo, pinLiveSetAllWorkspaces, pinLiveSetFps, pinLiveSetPaused, pinLiveSetTopmost, pinLiveSetWindow, pinPath, pinReady, pinResizeBegin, pinResizeEnd, pinResizeStep, pinStandby, pinZoom, quickSavePng, savePin, tracePage, type PinResizeDir } from "../api";
import { useI18n } from "../i18n";
import { formatFilename } from "../lib/filename";
import {
  LIVE_PIN_BAR_PX,
  PIN_MAX_OPACITY,
  PIN_MIN_OPACITY,
  PIN_OPACITY_STEP,
  clampScale,
  isDoubleClick,
  nextScale,
  pinGlowCssPx,
  type ClickStamp,
} from "../lib/pin";
import type { LivePinInfo, WindowInfo } from "../types";

type PinAssign = { id: string; width: number; height: number };
type LiveFrameNotice = { id: string; seq: number; width: number; height: number };
const LIVE_FPS_OPTIONS = [1, 5, 10, 15, 30, 60] as const;
const RESIZE_DIRS: PinResizeDir[] = ["n", "s", "e", "w", "nw", "ne", "sw", "se"];

export function Pin() {
  const { t, settings } = useI18n();
  const tRef = useRef(t);
  tRef.current = t;
  const settingsRef = useRef(settings);
  settingsRef.current = settings;
  const [failed, setFailed] = useState("");
  const [painted, setPainted] = useState(false);
  const [liveMode] = useState(() => new URLSearchParams(location.search).get("live") === "1");
  const [liveInfo, setLiveInfo] = useState<LivePinInfo | null>(null);
  const [openWindows, setOpenWindows] = useState<WindowInfo[]>([]);
  const [opacity, setOpacity] = useState(1);
  const [menu, setMenu] = useState(false);
  const [glow, setGlow] = useState(() => pinGlowCssPx(window.devicePixelRatio));
  const pinRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const ctxRef = useRef<CanvasRenderingContext2D | null>(null);
  const idRef = useRef("");
  const liveInfoRef = useRef<LivePinInfo | null>(null);
  liveInfoRef.current = liveInfo;
  const sizeRef = useRef({ w: 0, h: 0 });
  const lastClickRef = useRef<ClickStamp | null>(null);
  const revealedRef = useRef(false);
  const scaleRef = useRef(1);
  const zoomRaf = useRef(0);
  const zoomUp = useRef(true);
  const resizingRef = useRef(false);
  const resizeRafRef = useRef(0);

  useEffect(() => {
    const onResize = () => setGlow(pinGlowCssPx(window.devicePixelRatio));
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

  useEffect(() => {
    let cancel = false;
    const params = new URLSearchParams(location.search);
    const initialId = params.get("id") ?? "";
    const initialW = Number(params.get("w") || 0);
    const initialH = Number(params.get("h") || 0);
    async function show(id: string, width: number, height: number) {
      const canvas = canvasRef.current;
      if (cancel || !canvas || !id) return;
      idRef.current = id;
      setFailed("");
      try {
        if (!isTauri()) {
          const path = await pinPath(id);
          if (cancel) return;
          if (!path) {
            setFailed(tRef.current("empty"));
            return;
          }
          const image = await loadImage(path);
          if (cancel) return;
          canvas.width = image.naturalWidth;
          canvas.height = image.naturalHeight;
          sizeRef.current = { w: image.naturalWidth, h: image.naturalHeight };
          canvas.getContext("2d")?.drawImage(image, 0, 0);
          setPainted(true);
          return;
        }
        let drawW = width;
        let drawH = height;
        let pixels = await fetchPixels("pin_pixels", { id }, drawW, drawH, "pin");
        if (!pixels && liveMode) {
          const info = await pinLiveInfo(id).catch(() => null);
          if (info && info.width > 0 && info.height > 0) {
            drawW = info.width;
            drawH = info.height;
            pixels = await fetchPixels("pin_pixels", { id }, drawW, drawH, "pin");
          }
        }
        if (cancel) return;
        if (!pixels || !paintPixels(canvas, pixels, drawW, drawH, false)) {
          setFailed(tRef.current("empty"));
          return;
        }
        ctxRef.current = canvas.getContext("2d", { alpha: true });
        sizeRef.current = { w: drawW, h: drawH };
        tracePage("pin: pixels painted");
        setPainted(true);
        void revealPin(revealedRef);
      } catch (reason: unknown) {
        if (!cancel) setFailed(reason instanceof Error ? reason.message : String(reason));
      }
    }
    let stop: () => void = () => undefined;
    if (initialId && (initialW > 0 && initialH > 0 || !isTauri())) {
      void show(initialId, initialW, initialH);
    } else if (isTauri()) {
      void pinStandby();
      onEvent<PinAssign>("pin-assign", (payload) => {
        if (cancel || !payload?.id || !(payload.width > 0) || !(payload.height > 0)) return;
        tracePage("pin: assign received");
        revealedRef.current = false;
        scaleRef.current = 1;
        void show(payload.id, payload.width, payload.height);
      }).then((unlisten) => {
        if (cancel) unlisten();
        else stop = unlisten;
      }).catch(() => undefined);
    }
    return () => {
      cancel = true;
      stop();
    };
  }, []);

  useEffect(() => {
    if (!liveMode || !isTauri()) return;
    const id = new URLSearchParams(location.search).get("id") ?? "";
    if (!id) return;
    let cancel = false;
    let pulling = false;

    const drawLive = (pixels: Uint8ClampedArray<ArrayBuffer>, width: number, height: number) => {
      const canvas = canvasRef.current;
      if (cancel || !canvas || width <= 0 || height <= 0) return;
      if (canvas.width !== width || canvas.height !== height || !ctxRef.current) {
        canvas.width = width;
        canvas.height = height;
        ctxRef.current = canvas.getContext("2d", { alpha: true });
      }
      if (!ctxRef.current) return;
      ctxRef.current.putImageData(new ImageData(pixels, width, height), 0, 0);
      sizeRef.current = { w: width, h: height };
      setFailed("");
      setPainted(true);
      void revealPin(revealedRef);
    };

    void pinLiveInfo(id).then((info) => {
      if (!cancel && info) setLiveInfo(info);
    }).catch(() => undefined);

    void listOpenWindows().then((list) => {
      if (!cancel) setOpenWindows(list);
    }).catch(() => undefined);

    const stopBuffer = onLiveBufferFrame(id, (frame) => {
      if (cancel) return;
      drawLive(frame.pixels, frame.width, frame.height);
    });

    let stopFrame: () => void = () => undefined;
    let stopState: () => void = () => undefined;
    onEvent<LiveFrameNotice>("pin-live-frame", (notice) => {
      if (cancel || !notice || notice.id !== id || pulling) return;
      pulling = true;
      void fetchPixels("pin_pixels", { id }, notice.width, notice.height, "live")
        .then((pixels) => {
          if (!cancel && pixels) drawLive(pixels, notice.width, notice.height);
        })
        .catch(() => undefined)
        .finally(() => {
          pulling = false;
        });
    }).then((unlisten) => {
      if (cancel) unlisten();
      else stopFrame = unlisten;
    }).catch(() => undefined);

    onEvent<LivePinInfo>("pin-live-state", (info) => {
      if (!cancel && info && info.id === id) setLiveInfo(info);
    }).then((unlisten) => {
      if (cancel) unlisten();
      else stopState = unlisten;
    }).catch(() => undefined);

    return () => {
      cancel = true;
      stopBuffer();
      stopFrame();
      stopState();
    };
  }, [liveMode]);

  useEffect(() => {
    const node = pinRef.current;
    if (!node) return;
    const onWheel = (event: WheelEvent) => {
      if (!painted) return;
      event.preventDefault();
      if (event.ctrlKey || event.metaKey || event.altKey) {
        setOpacity((value) => Math.min(PIN_MAX_OPACITY, Math.max(PIN_MIN_OPACITY, value + (event.deltaY < 0 ? PIN_OPACITY_STEP : -PIN_OPACITY_STEP))));
      } else if (isTauri()) {
        zoomUp.current = event.deltaY < 0;
        if (zoomRaf.current) return;
        zoomRaf.current = requestAnimationFrame(() => {
          zoomRaf.current = 0;
          scaleRef.current = nextScale(scaleRef.current, zoomUp.current);
          void pinZoom(scaleRef.current);
        });
      }
    };
    node.addEventListener("wheel", onWheel, { passive: false });
    return () => {
      node.removeEventListener("wheel", onWheel);
      if (zoomRaf.current) cancelAnimationFrame(zoomRaf.current);
    };
  }, [painted]);

  async function handleSavePin() {
    const id = idRef.current;
    if (!id) return;
    const filename = formatFilename(settingsRef.current.filenameTemplate, {
      width: sizeRef.current.w || 1,
      height: sizeRef.current.h || 1,
    });
    if (settingsRef.current.quickSave && settingsRef.current.saveDir.trim() && isTauri()) {
      await savePin(id, "");
      return;
    }
    if (!isTauri()) {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
      if (!blob) return;
      await quickSavePng(new Uint8Array(await blob.arrayBuffer()), filename);
      return;
    }
    const dest = await pickSavePath(filename);
    if (dest) await savePin(id, dest);
  }

  useEffect(() => {
    if (!painted) return;
    function onKey(event: KeyboardEvent) {
      if (liveMode && event.code === "Space" && !event.ctrlKey && !event.metaKey && !event.altKey) {
        event.preventDefault();
        const nextPaused = !(liveInfoRef.current?.paused ?? false);
        void pinLiveSetPaused(nextPaused).then((info) => {
          if (info) setLiveInfo(info);
        });
        return;
      }
      if (event.key === "Escape" || ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "w")) {
        event.preventDefault();
        void closePin();
        return;
      }
      if (!(event.ctrlKey || event.metaKey)) return;
      const key = event.key.toLowerCase();
      if (key === "c") {
        event.preventDefault();
        void copyPin(idRef.current);
      } else if (key === "s") {
        event.preventDefault();
        void handleSavePin();
      } else if (key === "0") {
        event.preventDefault();
        scaleRef.current = 1;
        if (isTauri()) void pinZoom(1);
      } else if (key === "=" || key === "+") {
        event.preventDefault();
        scaleRef.current = clampScale(scaleRef.current * 1.1);
        if (isTauri()) void pinZoom(scaleRef.current);
      } else if (key === "-") {
        event.preventDefault();
        scaleRef.current = clampScale(scaleRef.current / 1.1);
        if (isTauri()) void pinZoom(scaleRef.current);
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [painted]);

  useEffect(() => {
    if (failed) void revealPin(revealedRef);
  }, [failed]);

  function onPointerDown(event: React.PointerEvent) {
    if (!painted) return;
    const target = event.target as HTMLElement;
    const onMenu = target.closest("button, select, input, label, .pin-menu, .pin-resize");
    if (menu && !onMenu && !target.closest(".pin-live-bar")) setMenu(false);
    if (event.button !== 0) return;
    if (onMenu) return;
    const onBar = Boolean(target.closest(".pin-live-bar"));
    const stamp = { time: Date.now(), x: event.clientX, y: event.clientY };
    if (!onBar && (event.detail >= 2 || isDoubleClick(lastClickRef.current, stamp))) {
      lastClickRef.current = null;
      event.preventDefault();
      void closePin();
      return;
    }
    if (!onBar) lastClickRef.current = stamp;
    if (!isTauri()) return;
    event.preventDefault();
    // Must start in this pointerdown turn. Awaiting the import first lets Windows
    // enter a modal move loop after the button is already up, which captures the mouse.
    void getCurrentWindow().startDragging();
  }

  function startResize(dir: PinResizeDir, event: React.PointerEvent<HTMLDivElement>) {
    if (!painted || !isTauri() || event.button !== 0) return;
    event.stopPropagation();
    event.preventDefault();
    if (menu) setMenu(false);
    resizingRef.current = true;
    try {
      event.currentTarget.setPointerCapture(event.pointerId);
    } catch {
      // Ignore if pointer capture is unavailable.
    }
    void pinResizeBegin(dir);
  }

  function moveResize() {
    if (!resizingRef.current || resizeRafRef.current) return;
    resizeRafRef.current = requestAnimationFrame(() => {
      resizeRafRef.current = 0;
      if (!resizingRef.current) return;
      void pinResizeStep().then((scale) => {
        if (typeof scale === "number" && scale > 0) scaleRef.current = scale;
      });
    });
  }

  function stopResize(event: React.PointerEvent<HTMLDivElement>) {
    if (!resizingRef.current) return;
    resizingRef.current = false;
    if (resizeRafRef.current) {
      cancelAnimationFrame(resizeRafRef.current);
      resizeRafRef.current = 0;
    }
    try {
      if (event.currentTarget.hasPointerCapture(event.pointerId)) {
        event.currentTarget.releasePointerCapture(event.pointerId);
      }
    } catch {
      // Ignore release errors.
    }
    void pinResizeEnd();
  }

  const liveStatus = liveInfo?.status ?? "live";
  const liveAlert = liveMode && (liveStatus === "paused" || liveStatus === "minimized" || liveStatus === "closed");
  const liveSourceTag = liveInfo
    ? liveInfo.kind === "window"
      ? (liveInfo.title ? ` · ${liveInfo.title}` : "")
      : ` · ${t("liveScreen")}`
    : "";
  const liveStatusLabel = liveStatus === "minimized"
    ? t("liveMinimized")
    : liveStatus === "closed"
      ? t("liveClosed")
      : liveStatus === "paused"
        ? `${t("livePaused")}${liveSourceTag}`
        : `${t("liveTag")}${liveSourceTag}`;

  return (
    <div
      ref={pinRef}
      className={failed ? "pin empty failed" : liveMode ? "pin live" : "pin"}
      data-alert={liveAlert ? "1" : undefined}
      style={{
        opacity: liveMode ? 1 : opacity,
        "--pin-glow": `${glow}px`,
        "--pin-top": `${liveMode ? glow + LIVE_PIN_BAR_PX : glow}px`,
      } as CSSProperties}
      onPointerDown={onPointerDown}
      onPointerEnter={() => {
        // Refresh the window list when the pointer enters; the bar itself is click-through while hidden.
        if (liveMode && isTauri()) {
          void listOpenWindows().then((list) => setOpenWindows(list)).catch(() => undefined);
        }
      }}
      onDoubleClick={(event) => {
        if (!painted) return;
        if ((event.target as HTMLElement).closest(".pin-resize, .pin-live-bar, .pin-menu, button, select, input, label")) return;
        void closePin();
      }}
      onContextMenu={(event) => {
        event.preventDefault();
        if (!painted) return;
        const onMenu = (event.target as HTMLElement).closest("button, select, input, label, .pin-menu, .pin-live-bar, .pin-resize");
        if (onMenu) return;
        setMenu((value) => !value);
      }}
    >
      {failed ? failed : <div className="pin-glow" aria-hidden="true" />}
      <canvas ref={canvasRef} style={liveMode ? { opacity } : undefined} />
      {painted && !failed && RESIZE_DIRS.map((dir) => (
        <div
          key={dir}
          className={`pin-resize ${dir}`}
          onPointerDown={(event) => startResize(dir, event)}
          onPointerMove={moveResize}
          onPointerUp={stopResize}
          onPointerCancel={stopResize}
          onLostPointerCapture={stopResize}
        />
      ))}
      {liveMode && painted && (
        <div className="pin-live-bar">
          <span className={`pin-live-badge status-${liveStatus}`} title={liveInfo?.title || undefined}>
            <i className="pin-live-dot" />
            {liveStatusLabel}
          </span>
          <div className="pin-live-actions">
            {openWindows.length > 0 && (
              <select
                className="pin-win-select"
                title={t("switchWindow")}
                value=""
                onChange={(event) => {
                  const chosen = openWindows.find((win) => String(win.id ?? "") === event.target.value);
                  event.currentTarget.blur();
                  if (!chosen || !chosen.id) return;
                  void pinLiveSetWindow(chosen.id, chosen.title).then((info) => {
                    if (info) setLiveInfo(info);
                  });
                }}
              >
                <option value="">{t("switchWindow")}</option>
                {openWindows.map((win) => (
                  <option key={win.id} value={String(win.id)}>
                    {win.title}
                  </option>
                ))}
              </select>
            )}
            <button
              type="button"
              className={liveInfo?.paused ? "on" : undefined}
              title={liveInfo?.paused ? t("liveResume") : t("livePause")}
              onClick={(event) => {
                event.currentTarget.blur();
                void pinLiveSetPaused(!(liveInfo?.paused ?? false)).then((info) => {
                  if (info) setLiveInfo(info);
                });
              }}
            >
              {liveInfo?.paused ? "▶" : "❚❚"}
            </button>
            <select
              title={t("liveFps")}
              value={liveInfo?.fps ?? 15}
              onChange={(event) => {
                const fps = Number(event.target.value);
                event.currentTarget.blur();
                void pinLiveSetFps(fps).then((info) => {
                  if (info) setLiveInfo(info);
                });
              }}
            >
              {LIVE_FPS_OPTIONS.map((fps) => (
                <option key={fps} value={fps}>{fps} fps</option>
              ))}
            </select>
            <button
              type="button"
              className={liveInfo?.topmost ?? true ? "on" : undefined}
              title={t("liveTopmost")}
              onClick={(event) => {
                event.currentTarget.blur();
                void pinLiveSetTopmost(!(liveInfo?.topmost ?? true)).then((info) => {
                  if (info) setLiveInfo(info);
                });
              }}
            >
              {t("liveTopmost")}
            </button>
            <button
              type="button"
              className={liveInfo?.allWorkspaces ?? true ? "on" : undefined}
              title={t("liveAllSpaces")}
              onClick={(event) => {
                event.currentTarget.blur();
                void pinLiveSetAllWorkspaces(!(liveInfo?.allWorkspaces ?? true)).then((info) => {
                  if (info) setLiveInfo(info);
                });
              }}
            >
              {t("liveAllSpaces")}
            </button>
            <label className="pin-live-opacity" title={t("liveOpacity")}>
              <span>{Math.round(opacity * 100)}%</span>
              <input
                type="range"
                min={PIN_MIN_OPACITY}
                max={PIN_MAX_OPACITY}
                step={PIN_OPACITY_STEP}
                value={opacity}
                onChange={(event) => setOpacity(Number(event.target.value))}
              />
            </label>
          </div>
          <button
            type="button"
            className="close"
            title={t("cancel")}
            onClick={(event) => {
              event.currentTarget.blur();
              void closePin();
            }}
          >
            ×
          </button>
        </div>
      )}
      {menu && (
        <div className="pin-menu">
          <button onClick={() => { setMenu(false); void copyPin(idRef.current); }}>{t("copy")}</button>
          <button onClick={() => { setMenu(false); void handleSavePin(); }}>{t("save")}</button>
          {isTauri() && <button onClick={() => { setMenu(false); void editPin(idRef.current); }}>{t("annotate")}</button>}
          {isTauri() && <button onClick={() => { setMenu(false); scaleRef.current = 1; void pinZoom(1); }}>100%</button>}
          {isTauri() && <button onClick={() => { setMenu(false); void closeAllPins(); }}>{t("closeAllPins")}</button>}
          <button onClick={() => { setMenu(false); void closePin(); }}>{t("cancel")}</button>
        </div>
      )}
    </div>
  );
}

async function revealPin(revealed: { current: boolean }) {
  if (!isTauri() || revealed.current) return;
  revealed.current = true;
  // The decode callback runs before the image is on the compositor. Wait one
  // paint, but don't wait forever if a cloaked window throttles frames.
  await new Promise<void>((resolve) => {
    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      resolve();
    };
    requestAnimationFrame(() => requestAnimationFrame(finish));
    window.setTimeout(finish, 48);
  });
  try {
    await pinReady();
  } catch {
    // The pin window may already have been closed.
  }
}

async function closePin() {
  if (!isTauri()) {
    window.close();
    return;
  }
  await getCurrentWindow().close();
}
