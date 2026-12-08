import { useEffect, useState } from "react";
import {
  closeCurrentWindow,
  copyFile,
  dragCurrentWindow,
  homeReady,
  imageSrc,
  listHistory,
  minimizeCurrentWindow,
  onEvent,
  openHistory,
  openSettings,
  pinClipboard,
  pinFile,
  startCapture,
  checkForUpdate,
  downloadUpdate,
  openReleasePage,
  type UpdateCheck,
} from "../api";
import { BrandLogo } from "../components/BrandLogo";
import { useI18n } from "../i18n";
import { formatDisplayName, formatWhen } from "../lib/format";
import { shortcutKeys } from "../lib/shortcut";
import type { HistoryItem } from "../types";

export function Home() {
  const { t, settings } = useI18n();
  const [items, setItems] = useState<HistoryItem[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [update, setUpdate] = useState<UpdateCheck | null>(null);
  const [updating, setUpdating] = useState(false);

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

  useEffect(() => {
    let cancel = false;
    const timer = window.setTimeout(() => {
      checkForUpdate()
        .then((info) => { if (!cancel && info.available) setUpdate(info); })
        .catch(() => undefined);
    }, 1200);
    return () => {
      cancel = true;
      window.clearTimeout(timer);
    };
  }, []);

  const captureKeys = shortcutKeys(settings.captureShortcut);
  const pinKeys = shortcutKeys(settings.pinShortcut);

  return (
    <main className="home">
      <header
        className="home-top"
        onPointerDown={(event) => {
          if (!(event.target as HTMLElement).closest("button")) void dragCurrentWindow();
        }}
      >
        <div className="home-brand">
          <span className="home-logo" aria-hidden="true">
            <BrandLogo size={30} />
          </span>
          <div className="home-brand-text">
            <h1 className="home-app-name">FloatShot</h1>
            <p className="home-tagline" title={t("tagline")}>{t("tagline")}</p>
          </div>
        </div>
        <div className="home-chrome">
          <nav className="home-nav">
            {/* PREVIEW: always show update icon left of History; restore available-only after confirm */}
            <button
              type="button"
              className={updating ? "update-btn busy" : update?.available ? "update-btn" : "update-btn muted"}
              title={
                update?.available && update.latest
                  ? `${t("updateAvailable")} v${update.latest}`
                  : update?.available
                    ? t("updateAvailable")
                    : t("checkUpdate")
              }
              aria-label={update?.available ? t("downloadUpdate") : t("checkUpdate")}
              disabled={updating}
              onClick={() => {
                setUpdating(true);
                const run = async () => {
                  try {
                    if (update?.available && update.downloadUrl) {
                      await downloadUpdate(update.downloadUrl, update.assetName ?? undefined);
                      setMessage(t("updateReady"));
                      return;
                    }
                    if (update?.available) {
                      await openReleasePage();
                      return;
                    }
                    const info = await checkForUpdate();
                    setUpdate(info);
                    if (info.available && info.downloadUrl) {
                      setMessage(info.latest ? `${t("updateAvailable")} v${info.latest}` : t("updateAvailable"));
                    } else if (info.available) {
                      await openReleasePage();
                    } else {
                      window.alert(t("updateUpToDate"));
                    }
                  } catch (error: unknown) {
                    setMessage(error instanceof Error ? error.message : t("updateFailed"));
                  } finally {
                    setUpdating(false);
                  }
                };
                void run();
              }}
            >
              <svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true">
                <circle cx="8" cy="8" r="6.1" stroke="currentColor" strokeWidth="1.6" />
                <path d="M8 4.2v5.2" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
                <path d="M5.4 7.8L8 10.5l2.6-2.7" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </button>
            <button type="button" className="nav-pill" onClick={() => void openHistory()}>
              <svg width="12" height="12" viewBox="0 0 16 16" fill="none" aria-hidden="true">
                <circle cx="8" cy="8" r="5.8" stroke="currentColor" strokeWidth="1.4" />
                <path d="M8 4.8v3.4l2.3 1.3" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
              <span>{t("history")}</span>
            </button>
            <button type="button" className="nav-pill" onClick={() => void openSettings()}>
              <svg width="12" height="12" viewBox="0 0 16 16" fill="none" aria-hidden="true">
                <path d="M2.5 4.5h1.6m2.8 0h6.6M2.5 8h6.6m2.8 0h1.6M2.5 11.5h2.6m2.8 0h5.6" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
                <circle cx="5.5" cy="4.5" r="1.4" stroke="currentColor" strokeWidth="1.4" />
                <circle cx="10.5" cy="8" r="1.4" stroke="currentColor" strokeWidth="1.4" />
                <circle cx="6.5" cy="11.5" r="1.4" stroke="currentColor" strokeWidth="1.4" />
              </svg>
              <span>{t("settings")}</span>
            </button>
          </nav>
          <span className="chrome-sep" aria-hidden="true" />
          <button
            type="button"
            className="win-btn"
            aria-label="Minimize"
            onClick={() => void minimizeCurrentWindow()}
          >
            <svg width="11" height="11" viewBox="0 0 12 12" fill="none" aria-hidden="true">
              <path d="M2.5 6h7" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
            </svg>
          </button>
          <button
            type="button"
            className="win-btn close"
            aria-label={t("cancel")}
            onClick={() => void closeCurrentWindow()}
          >
            <svg width="11" height="11" viewBox="0 0 12 12" fill="none" aria-hidden="true">
              <path d="M3 3l6 6M9 3L3 9" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
            </svg>
          </button>
        </div>
      </header>
      <div className="home-actions">
        <button type="button" className="primary home-capture" disabled={busy} onClick={() => {
          setBusy(true);
          setMessage("");
          startCapture().catch((error: unknown) => {
            setMessage(error instanceof Error ? error.message : String(error));
          }).finally(() => setBusy(false));
        }}>
          <span className="home-capture-label">
            <svg width="15" height="15" viewBox="0 0 16 16" fill="none" aria-hidden="true">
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
        <button type="button" className="home-pin" disabled={busy} onClick={() => {
          setBusy(true);
          setMessage("");
          pinClipboard()
            .then(() => setMessage(t("pinned")))
            .catch(async (error: unknown) => {
              if (items[0]) {
                await pinFile(items[0].file, 120, 120);
                setMessage(t("pinned"));
                return;
              }
              throw error;
            })
            .catch((error: unknown) => {
              setMessage(error instanceof Error ? error.message : String(error));
            })
            .finally(() => setBusy(false));
        }}>
          <span className="home-capture-label">
            <svg width="15" height="15" viewBox="0 0 16 16" fill="none" aria-hidden="true">
              <path d="M5.4 10H3.8a1.5 1.5 0 0 1-1.5-1.5V4.7a1.5 1.5 0 0 1 1.5-1.5h5.1a1.5 1.5 0 0 1 1.5 1.5V6" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
              <rect x="5.4" y="6" width="8.3" height="6.8" rx="1.5" stroke="currentColor" strokeWidth="1.4" />
            </svg>
            <span>{t("pin")}</span>
          </span>
          {pinKeys.length > 0 && (
            <span className="home-keys">
              {pinKeys.map((key) => <kbd key={key}>{key}</kbd>)}
            </span>
          )}
        </button>
      </div>
      {message && (
        <div className="home-toast" role="status">
          <span className="home-toast-icon" aria-hidden="true">
            <svg width="13" height="13" viewBox="0 0 16 16" fill="none">
              <path d="M3.5 8.2 6.6 11.2 12.6 4.8" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </span>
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
          {items.length > 0 && (
            <button type="button" className="ghost recent-more" onClick={() => void openHistory()}>
              {t("history")} →
            </button>
          )}
        </div>
        {!loaded ? (
          <div className="thumbs" aria-hidden="true">
            {[0, 1, 2, 3].map((slot) => (
              <div key={slot} className="thumb-skeleton">
                <div className="thumb-skeleton-media" />
                <div className="thumb-skeleton-line" />
              </div>
            ))}
          </div>
        ) : items.length === 0 ? (
          <div className="empty-note">
            <svg width="26" height="26" viewBox="0 0 24 24" fill="none" aria-hidden="true">
              <path d="M7 3H5a2 2 0 0 0-2 2v2M17 3h2a2 2 0 0 1 2 2v2M7 21H5a2 2 0 0 1-2-2v-2M17 21h2a2 2 0 0 0 2-2v-2" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
              <rect x="7" y="7" width="10" height="10" rx="2" stroke="currentColor" strokeWidth="1.5" />
            </svg>
            <strong>{t("empty")}</strong>
            <span>{t("emptyHint")}</span>
          </div>
        ) : (
          <div className="thumbs">
            {items.map((item) => {
              const title = formatDisplayName(item, t("capture"));
              return (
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
                    <img src={imageSrc(item.file)} alt={title} loading="lazy" decoding="async" />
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
                    <span className="thumb-name">{title}</span>
                    <small>{formatWhen(item.createdAt)}</small>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
      <footer>{t("tray")}</footer>
    </main>
  );
}
