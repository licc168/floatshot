import { useCallback, useEffect, useRef, useState } from "react";
import { beginRecording, ffmpegAvailable, isTauri, listOpenWindows, recordingStatus, selectRecordingWindow, setRecordingPaused, stopRecording, type RecordAudio, type RecordingState } from "../api";
import { useI18n } from "../i18n";
import type { WindowInfo } from "../types";

const IDLE: RecordingState = {
  id: "",
  running: false,
  paused: false,
  autoPaused: false,
  done: false,
  ready: true,
  audioSupported: false,
  hasWindow: false,
  targetKind: "region",
  windowTitle: "",
  elapsedMs: 0,
  limitMs: 3_600_000,
  width: 0,
  height: 0,
  frames: 0,
  message: "",
};

function SpeakerIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M11 5L6 9H2v6h4l5 4V5z" />
      <path d="M15.5 8.5a5 5 0 0 1 0 7" />
      <path d="M18.5 5.5a9 9 0 0 1 0 13" />
    </svg>
  );
}

function MicIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="9" y="2.5" width="6" height="11" rx="3" />
      <path d="M5 10.5a7 7 0 0 0 14 0" />
      <path d="M12 17.5V21" />
      <path d="M8.5 21h7" />
    </svg>
  );
}

function CursorIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M5 3l14 7.2-6 1.9-3.1 6.1L5 3z" />
    </svg>
  );
}

function WindowIcon() {
  return (
    <svg width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="2" y="2.5" width="12" height="11" rx="2" />
      <path d="M2 5.8h12" />
    </svg>
  );
}

function CloseIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
      <path d="M6 6l12 12M18 6L6 18" />
    </svg>
  );
}

function PauseIcon() {
  return (
    <svg width="13" height="13" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <rect x="6" y="4.5" width="4.2" height="15" rx="1.2" />
      <rect x="13.8" y="4.5" width="4.2" height="15" rx="1.2" />
    </svg>
  );
}

function PlayIcon() {
  return (
    <svg width="13" height="13" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M7 4.8a1 1 0 0 1 1.5-.86l11 6.4a1 1 0 0 1 0 1.72l-11 6.4A1 1 0 0 1 7 17.6V4.8z" />
    </svg>
  );
}

function StopIcon() {
  return (
    <svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <rect x="5" y="5" width="14" height="14" rx="2.5" />
    </svg>
  );
}

function RecordDotIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <circle cx="12" cy="12" r="6" />
    </svg>
  );
}

export function Recorder() {
  const { t } = useI18n();
  const [sessionId] = useState(() => new URLSearchParams(window.location.search).get("id") ?? "");
  const [status, setStatus] = useState<RecordingState>(IDLE);
  const [ffmpeg, setFfmpeg] = useState(false);
  const [format, setFormat] = useState<"gif" | "mp4">("mp4");
  const [lockWindow, setLockWindow] = useState(true);
  const [speaker, setSpeaker] = useState(true);
  const [mic, setMic] = useState(true);
  const [cursor, setCursor] = useState(true);
  const [message, setMessage] = useState("");
  const [starting, setStarting] = useState(false);
  const [live, setLive] = useState(false);
  const [openWindows, setOpenWindows] = useState<WindowInfo[]>([]);
  const stoppingRef = useRef(false);

  const refreshWindows = useCallback(() => {
    if (!isTauri()) return;
    void listOpenWindows().then((list) => setOpenWindows(list)).catch(() => undefined);
  }, []);

  const finishRecording = useCallback(() => {
    if (stoppingRef.current) return;
    stoppingRef.current = true;
    setMessage(t("recordSaving"));
    stopRecording(sessionId).then(() => closeRecorder()).catch((error: unknown) => {
      stoppingRef.current = false;
      setMessage(error instanceof Error ? error.message : String(error));
    });
  }, [sessionId, t]);

  useEffect(() => {
    if (!isTauri()) {
      setFormat("gif");
    } else {
      refreshWindows();
      void ffmpegAvailable().then((ready) => {
        setFfmpeg(ready);
        if (!ready) setFormat("gif");
      }).catch(() => setFormat("gif"));
    }
  }, [refreshWindows]);

  useEffect(() => {
    const poll = () => {
      recordingStatus(sessionId).then((next) => {
        setStatus(next);
        if (next.message) setMessage(next.message);
      }).catch((error: unknown) => {
        setMessage(error instanceof Error ? error.message : String(error));
      });
    };
    poll();
    if (!isTauri()) return;
    const timer = window.setInterval(poll, 300);
    return () => window.clearInterval(timer);
  }, [sessionId]);

  useEffect(() => {
    if (!status.done) return;
    finishRecording();
  }, [status.done, finishRecording]);

  const isLive = live || status.running || status.paused || Boolean(status.autoPaused) || status.done;
  const hasMessage = message.trim().length > 0;
  const hasWindow = Boolean(status.hasWindow);
  const showTargetRow = hasWindow || openWindows.length > 0;
  const isWindowLocked = hasWindow && lockWindow;
  const showLiveSub = isLive && ((status.targetKind === "window" && Boolean(status.windowTitle)) || Boolean(status.autoPaused) || hasMessage);

  useEffect(() => {
    void resize(isLive, isLive ? showLiveSub : hasMessage, showTargetRow);
  }, [isLive, showLiveSub, hasMessage, showTargetRow]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !status.running) void closeRecorder();
      if (event.key === " " && status.running) {
        event.preventDefault();
        void setRecordingPaused(sessionId, !status.paused);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [sessionId, status.running, status.paused]);

  const audioSupported = status.audioSupported === true;
  const audioOn = format === "mp4" && audioSupported;
  const fps = format === "gif" ? 10 : 30;
  const width = status.width;
  const height = status.height;
  const hint = !ffmpeg
    ? t("recordNeedFfmpeg")
    : format === "gif"
      ? t("recordGifSilent")
      : isWindowLocked
        ? t("recordWindowHint")
        : audioOn && speaker
          ? t("recordSpeakerHint")
          : "";

  if (isLive) {
    const dotClass = status.autoPaused ? "dot minimized" : status.paused ? "dot paused" : "dot";
    const subText = hasMessage
      ? message
      : status.autoPaused
        ? t("recordMinimizedPaused")
        : status.windowTitle || "";
    return (
      <div className={showLiveSub ? "recorder recording has-msg" : "recorder recording"}>
        <div className="rec-bar-row">
          <div className="recorder-main" onPointerDown={() => void drag()}>
            <span className={dotClass} />
            <strong className="clock">{clock(status.elapsedMs)}</strong>
            <span className="fmt-pill">{format.toUpperCase()}</span>
          </div>
          <span className="rec-divider" />
          <button
            type="button"
            className="bar-btn pause"
            title={status.paused ? t("recordResume") : t("recordPause")}
            onPointerDown={(event) => event.stopPropagation()}
            onClick={() => {
              void setRecordingPaused(sessionId, !status.paused);
            }}
          >
            {status.paused ? <PlayIcon /> : <PauseIcon />}
            <span>{status.paused ? t("recordResume") : t("recordPause")}</span>
          </button>
          <button
            type="button"
            className="bar-btn stop"
            onPointerDown={(event) => event.stopPropagation()}
            onClick={finishRecording}
          >
            <StopIcon />
            <span>{t("recordEnd")}</span>
          </button>
        </div>
        {showLiveSub && (
          <div className="rec-sub">
            {status.targetKind === "window" && status.windowTitle && !hasMessage && !status.autoPaused && (
              <span className="rec-win-chip" title={status.windowTitle}>
                <WindowIcon />
                <span>{status.windowTitle}</span>
              </span>
            )}
            {(hasMessage || status.autoPaused) && (
              <small className={status.autoPaused && !hasMessage ? "rec-msg warn" : "rec-msg"}>{subText}</small>
            )}
          </div>
        )}
      </div>
    );
  }

  return (
    <div className={hasMessage ? "recorder ready has-msg" : "recorder ready"}>
      <div className="rec-head" onPointerDown={() => void drag()}>
        <div className="rec-title">
          <span className="dot" />
          <span>{isWindowLocked ? t("recordWindowTitle") : t("recordTitle")}</span>
        </div>
        <div className="rec-head-right">
          {width > 0 && (
            <span className="meta-pill">
              {width} × {height} · {fps} FPS
            </span>
          )}
          <button
            type="button"
            className="icon-close"
            title={t("cancel")}
            onPointerDown={(event) => event.stopPropagation()}
            onClick={() => void closeRecorder()}
          >
            <CloseIcon />
          </button>
        </div>
      </div>

      {showTargetRow && (
        <div className="rec-target">
          {openWindows.length > 0 ? (
            <label className="rec-win-picker" title={status.windowTitle || t("switchWindow")}>
              <WindowIcon />
              <select
                className="rec-win-select"
                value={isWindowLocked && status.windowId ? String(status.windowId) : ""}
                onFocus={refreshWindows}
                onChange={(event) => {
                  const chosen = event.target.value;
                  if (!chosen) {
                    setLockWindow(false);
                    void selectRecordingWindow(sessionId, null).then((next) => {
                      if (next) setStatus(next);
                    }).catch(() => undefined);
                    return;
                  }
                  const target = openWindows.find((win) => String(win.id ?? "") === chosen);
                  if (!target || !target.id) return;
                  setLockWindow(true);
                  void selectRecordingWindow(sessionId, {
                    windowId: target.id,
                    windowTitle: target.title,
                    width: target.width,
                    height: target.height,
                  }).then((next) => {
                    if (next) setStatus(next);
                  }).catch((error: unknown) => {
                    setMessage(error instanceof Error ? error.message : String(error));
                  });
                }}
              >
                <option value="">{hasWindow && !lockWindow ? t("recordScreenArea") : t("pickWindow")}</option>
                {hasWindow && status.windowId && !openWindows.some((win) => win.id === status.windowId) && (
                  <option value={String(status.windowId)}>{status.windowTitle || t("recordWindowTitle")}</option>
                )}
                {openWindows.map((win) => (
                  <option key={win.id} value={String(win.id)}>
                    {win.title} ({win.width}×{win.height})
                  </option>
                ))}
              </select>
            </label>
          ) : (
            <span className="rec-target-name" title={status.windowTitle || undefined}>
              <WindowIcon />
              <span>{status.windowTitle || t("recordWindowTitle")}</span>
            </span>
          )}
          <div className="seg-pill compact">
            <button
              type="button"
              className={isWindowLocked ? "seg on" : "seg"}
              disabled={!hasWindow}
              onClick={() => setLockWindow(true)}
            >
              {t("recordLockWindow")}
            </button>
            <button
              type="button"
              className={!isWindowLocked ? "seg on" : "seg"}
              onClick={() => setLockWindow(false)}
            >
              {t("recordScreenArea")}
            </button>
          </div>
        </div>
      )}

      <div className="rec-row">
        <span className="label">{t("recordFormat")}</span>
        <div className="seg-pill">
          <button
            type="button"
            className={format === "mp4" ? "seg on" : "seg"}
            disabled={!ffmpeg}
            title={ffmpeg ? "MP4" : t("recordNeedFfmpeg")}
            onClick={() => setFormat("mp4")}
          >
            MP4
          </button>
          <button
            type="button"
            className={format === "gif" ? "seg on" : "seg"}
            onClick={() => setFormat("gif")}
          >
            GIF
          </button>
        </div>
      </div>

      <div className="toggles">
        <button
          type="button"
          className={speaker && audioOn ? "chip on" : "chip"}
          disabled={!audioOn}
          onClick={() => setSpeaker((value) => !value)}
        >
          <SpeakerIcon />
          <span>{t("recordSpeaker")}</span>
        </button>
        <button
          type="button"
          className={mic && audioOn ? "chip on" : "chip"}
          disabled={!audioOn}
          onClick={() => setMic((value) => !value)}
        >
          <MicIcon />
          <span>{t("recordMic")}</span>
        </button>
        <button
          type="button"
          className={cursor ? "chip on" : "chip"}
          onClick={() => setCursor((value) => !value)}
        >
          <CursorIcon />
          <span>{t("recordCursor")}</span>
        </button>
      </div>

      {hint && <p className="hint">{hint}</p>}
      {hasMessage && <small className="rec-msg">{message}</small>}

      <button
        type="button"
        className="start"
        disabled={starting}
        onClick={() => {
          const audio: RecordAudio = !audioOn ? "none" : speaker && mic ? "both" : speaker ? "speaker" : mic ? "mic" : "none";
          setStarting(true);
          setMessage("");
          void beginRecording(sessionId, format, audio, cursor, hasWindow ? lockWindow : false).then(() => {
            setLive(true);
          }).catch((error: unknown) => {
            setMessage(error instanceof Error ? error.message : String(error));
          }).finally(() => setStarting(false));
        }}
      >
        <RecordDotIcon />
        <span>{t("recordStart")}</span>
      </button>
    </div>
  );
}

function clock(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const seconds = total % 60;
  return [hours, minutes, seconds].map((part) => String(part).padStart(2, "0")).join(":");
}

async function resize(recording: boolean, hasSub: boolean, hasWindow: boolean) {
  if (!isTauri()) return;
  try {
    const { getCurrentWindow, LogicalSize } = await import("@tauri-apps/api/window");
    const win = getCurrentWindow();
    const width = recording ? 356 : 368;
    const height = recording
      ? (hasSub ? 78 : 54)
      : hasWindow
        ? (hasSub ? 284 : 262)
        : (hasSub ? 246 : 224);
    await win.setSize(new LogicalSize(width, height));
    await win.show();
  } catch {
    // Ignore transient window resize errors.
  }
}

async function drag() {
  if (!isTauri()) return;
  const { getCurrentWindow } = await import("@tauri-apps/api/window");
  await getCurrentWindow().startDragging();
}

async function closeRecorder() {
  if (!isTauri()) return;
  const { getCurrentWindow } = await import("@tauri-apps/api/window");
  await getCurrentWindow().close();
}
