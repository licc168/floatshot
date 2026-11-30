import { useCallback, useEffect, useRef, useState } from "react";
import { beginRecording, ffmpegAvailable, isTauri, recordingStatus, setRecordingPaused, stopRecording, type RecordAudio, type RecordingState } from "../api";
import { useI18n } from "../i18n";

const IDLE: RecordingState = {
  running: false,
  paused: false,
  done: false,
  ready: true,
  audioSupported: false,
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
  const [status, setStatus] = useState<RecordingState>(IDLE);
  const [ffmpeg, setFfmpeg] = useState(false);
  const [format, setFormat] = useState<"gif" | "mp4">("mp4");
  const [speaker, setSpeaker] = useState(true);
  const [mic, setMic] = useState(true);
  const [cursor, setCursor] = useState(true);
  const [message, setMessage] = useState("");
  const [starting, setStarting] = useState(false);
  const [live, setLive] = useState(false);
  const stoppingRef = useRef(false);

  const finishRecording = useCallback(() => {
    if (stoppingRef.current) return;
    stoppingRef.current = true;
    setMessage(t("recordSaving"));
    stopRecording().then(() => closeRecorder()).catch((error: unknown) => {
      stoppingRef.current = false;
      setMessage(error instanceof Error ? error.message : String(error));
    });
  }, [t]);

  useEffect(() => {
    if (!isTauri()) return;
    void ffmpegAvailable().then((ready) => {
      setFfmpeg(ready);
      if (!ready) setFormat("gif");
    }).catch(() => setFormat("gif"));
  }, []);

  useEffect(() => {
    if (!isTauri()) return;
    const poll = () => {
      recordingStatus().then((next) => {
        setStatus(next);
        if (next.message) setMessage(next.message);
      }).catch((error: unknown) => {
        setMessage(error instanceof Error ? error.message : String(error));
      });
    };
    poll();
    const timer = window.setInterval(poll, 300);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!status.done) return;
    finishRecording();
  }, [status.done, finishRecording]);

  const isLive = live || status.running || status.paused || status.done;
  const hasMessage = message.trim().length > 0;

  useEffect(() => {
    void resize(isLive, hasMessage);
  }, [isLive, hasMessage]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !status.running) void closeRecorder();
      if (event.key === " " && status.running) {
        event.preventDefault();
        void setRecordingPaused(!status.paused);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [status.running, status.paused]);

  const audioSupported = status.audioSupported === true;
  const audioOn = format === "mp4" && audioSupported;
  const fps = format === "gif" ? 10 : 30;
  const width = status.width;
  const height = status.height;
  const hint = !ffmpeg
    ? t("recordNeedFfmpeg")
    : format === "gif"
      ? t("recordGifSilent")
      : audioOn && speaker
        ? t("recordSpeakerHint")
        : "";

  if (isLive) {
    return (
      <div className={hasMessage ? "recorder recording has-msg" : "recorder recording"}>
        <div className="rec-bar-row">
          <div className="recorder-main" onPointerDown={() => void drag()}>
            <span className={status.paused ? "dot paused" : "dot"} />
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
              void setRecordingPaused(!status.paused);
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
        {hasMessage && <small className="rec-msg">{message}</small>}
      </div>
    );
  }

  return (
    <div className={hasMessage ? "recorder ready has-msg" : "recorder ready"}>
      <div className="rec-head" onPointerDown={() => void drag()}>
        <div className="rec-title">
          <span className="dot" />
          <span>{t("recordTitle")}</span>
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
          void beginRecording(format, audio, cursor).then(() => {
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

async function resize(recording: boolean, hasMessage: boolean) {
  if (!isTauri()) return;
  const { getCurrentWindow, LogicalSize } = await import("@tauri-apps/api/window");
  const win = getCurrentWindow();
  const width = recording ? 328 : 368;
  const height = recording ? (hasMessage ? 82 : 54) : (hasMessage ? 246 : 224);
  await win.setSize(new LogicalSize(width, height));
  await win.show();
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
