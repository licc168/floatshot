import { useEffect, useState } from "react";
import { copyFile, homeReady, imageSrc, listHistory, onEvent, openHistory, openSettings, pinFile, startCapture } from "../api";
import { useI18n } from "../i18n";
import { shortcutKeys } from "../lib/shortcut";
import type { HistoryItem } from "../types";

export function Home() {
  const { t, settings } = useI18n();
  const [items, setItems] = useState<HistoryItem[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let cancel = false;
    let stop: (() => void) | undefined;
    const fallbackTimer = window.setTimeout(() => {
      void homeReady();
    }, 80);
    listHistory("", "all")
      .then((rows) => { if (!cancel) setItems(rows.slice(0, 6)); })
      .catch(() => { if (!cancel) setItems([]); })
      .finally(() => {
        if (cancel) return;
        setLoaded(true);
        window.clearTimeout(fallbackTimer);
        void homeReady();
      });
    onEvent<string>("capture-error", (msg) => { if (!cancel) setMessage(msg); })
      .then((unlisten) => { if (cancel) unlisten(); else stop = unlisten; })
      .catch(() => undefined);
    return () => {
      cancel = true;
      window.clearTimeout(fallbackTimer);
      stop?.();
    };
  }, []);

  const captureKeys = shortcutKeys(settings.captureShortcut);
  const pinKeys = shortcutKeys(settings.pinShortcut);

  return (
    <main className="home">
      <header className="home-top">
        <div className="home-brand">
          <span className="home-logo" aria-hidden="true">
            <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
              <path d="M5.2 2.5H3.5a1 1 0 0 0-1 1v1.7M10.8 2.5h1.7a1 1 0 0 1 1 1v1.7M5.2 13.5H3.5a1 1 0 0 1-1-1v-1.7M10.8 13.5h1.7a1 1 0 0 0 1-1v-1.7" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
              <rect x="5.5" y="5.5" width="5" height="5" rx="1.2" stroke="currentColor" strokeWidth="1.4" />
            </svg>
          </span>
          <div className="home-brand-text">
            <strong>Shotlet</strong>
            <h1>{t("tagline")}</h1>
          </div>
        </div>
        <nav className="home-nav">
          <button className="nav-pill" onClick={() => void openHistory()}>
            <svg width="13" height="13" viewBox="0 0 16 16" fill="none" aria-hidden="true">
              <circle cx="8" cy="8" r="5.8" stroke="currentColor" strokeWidth="1.4" />
              <path d="M8 4.8v3.4l2.3 1.3" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            <span>{t("history")}</span>
          </button>
          <button className="nav-pill" onClick={() => void openSettings()}>
            <svg width="13" height="13" viewBox="0 0 16 16" fill="none" aria-hidden="true">
              <path d="M2.5 4.5h11M2.5 8h11M2.5 11.5h11" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
              <circle cx="5.5" cy="4.5" r="1.4" fill="var(--panel)" stroke="currentColor" strokeWidth="1.4" />
              <circle cx="10.5" cy="8" r="1.4" fill="var(--panel)" stroke="currentColor" strokeWidth="1.4" />
              <circle cx="6.5" cy="11.5" r="1.4" fill="var(--panel)" stroke="currentColor" strokeWidth="1.4" />
            </svg>
            <span>{t("settings")}</span>
          </button>
        </nav>
      </header>
      <button className="primary home-capture" disabled={busy} onClick={() => {
        setBusy(true);
        setMessage("");
        startCapture().catch((error: unknown) => {
          setMessage(error instanceof Error ? error.message : String(error));
        }).finally(() => setBusy(false));
      }}>
        <span className="home-capture-label">
          <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
            <path d="M8 2.5v2M8 11.5v2M2.5 8h2M11.5 8h2" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
            <circle cx="8" cy="8" r="3.4" stroke="currentColor" strokeWidth="1.5" />
          </svg>
          <span>{t("capture")}</span>
        </span>
        {captureKeys.length > 0 && (
          <span className="home-keys">
            {captureKeys.map((key) => <kbd key={key}>{key}</kbd>)}
          </span>
        )}
      </button>
      {message && (
        <div className="home-toast" role="status">
          <span className="home-toast-dot" aria-hidden="true" />
          <span className="home-toast-text">{message}</span>
          <button type="button" className="ghost home-toast-close" aria-label={t("cancel")} onClick={() => setMessage("")}>×</button>
        </div>
      )}
      <section className="recent">
        <div className="recent-head">
          <div className="recent-title">
            <h2>{t("recent")}</h2>
            {items.length > 0 && <span className="count-pill">{items.length}</span>}
          </div>
          {pinKeys.length > 0 && (
            <p className="key-group">
              <span className="muted">{t("pinHotkey")}</span>
              {pinKeys.map((key) => <kbd key={key}>{key}</kbd>)}
            </p>
          )}
        </div>
        {loaded && items.length === 0 ? <p className="muted empty-note">{t("empty")}</p> : (
          <div className="thumbs">
            {items.map((item) => (
              <div
                key={item.id}
                role="button"
                tabIndex={0}
                className="thumb"
                title={item.name}
                onClick={() => void openHistory()}
                onKeyDown={(event) => {
                  if (event.target === event.currentTarget && (event.key === "Enter" || event.key === " ")) {
                    event.preventDefault();
                    void openHistory();
                  }
                }}
              >
                <div className="thumb-media">
                  <img src={imageSrc(item.file)} alt={item.name} loading="lazy" decoding="async" />
                  <div className="thumb-actions">
                    <button
                      type="button"
                      onClick={(event) => {
                        event.stopPropagation();
                        void copyFile(item.file)
                          .then(() => setMessage(t("copied")))
                          .catch((error: unknown) => setMessage(error instanceof Error ? error.message : String(error)));
                      }}
                    >
                      {t("copy")}
                    </button>
                    <button
                      type="button"
                      onClick={(event) => {
                        event.stopPropagation();
                        void pinFile(item.file, 80, 80)
                          .then(() => setMessage(t("pinned")))
                          .catch((error: unknown) => setMessage(error instanceof Error ? error.message : String(error)));
                      }}
                    >
                      {t("pin")}
                    </button>
                  </div>
                </div>
                <div className="thumb-meta">
                  <span className="thumb-name">{item.name}</span>
                  <small>{formatWhen(item.createdAt)}</small>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
      <footer>{t("tray")}</footer>
    </main>
  );
}

function formatWhen(ms: number): string {
  const date = new Date(ms);
  if (Number.isNaN(date.getTime())) return "";
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
}
