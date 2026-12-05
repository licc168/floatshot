import { useEffect, useState } from "react";
import { copyFile, deleteCaptures, exportCaptures, imageSrc, listHistory, openEditorRecord, pickDirectory, pinFile, purgeDeleted, renameCapture, restoreCaptures, setFavorite, setTags } from "../api";
import { useI18n } from "../i18n";
import { formatDisplayName, formatWhen } from "../lib/format";
import type { HistoryItem } from "../types";

export function History() {
  const { t } = useI18n();
  const [query, setQuery] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const [filter, setFilter] = useState("all");
  const [layout, setLayout] = useState<"grid" | "list">("grid");
  const [items, setItems] = useState<HistoryItem[]>([]);
  const [selected, setSelected] = useState<string[]>([]);
  const [message, setMessage] = useState("");

  async function reload(term = query) {
    setItems(await listHistory(term, filter));
  }

  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedQuery(query), 200);
    return () => window.clearTimeout(timer);
  }, [query]);

  useEffect(() => {
    let cancel = false;
    listHistory(debouncedQuery, filter)
      .then((rows) => { if (!cancel) setItems(rows); })
      .catch((error: unknown) => { if (!cancel) setMessage(error instanceof Error ? error.message : String(error)); });
    return () => { cancel = true; };
  }, [debouncedQuery, filter]);

  const current = items.find((item) => item.id === selected[selected.length - 1]);

  function toggle(id: string, event: React.MouseEvent) {
    if (event.metaKey || event.ctrlKey) {
      setSelected((ids) => ids.includes(id) ? ids.filter((item) => item !== id) : [...ids, id]);
      return;
    }
    setSelected([id]);
  }

  async function run(task: () => Promise<void>) {
    setMessage("");
    try {
      await task();
      await reload();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : String(error));
    }
  }

  return (
    <main className="history">
      <header>
        <div className="history-title">
          <h1>{t("history")}</h1>
          <span className="count-pill">{items.length}</span>
        </div>
        <div className="search-field">
          <svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true">
            <circle cx="7.2" cy="7.2" r="4.6" stroke="currentColor" strokeWidth="1.4" />
            <path d="m10.7 10.7 3 3" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
          </svg>
          <input value={query} placeholder={t("search")} onChange={(event) => setQuery(event.target.value)} />
          {query && (
            <button type="button" className="ghost search-clear" aria-label={t("clearSearch")} onClick={() => setQuery("")}>
              ×
            </button>
          )}
        </div>
      </header>
      <div className="filterbar">
        <div className="filters">
          {(["all", "favorite", "deleted"] as const).map((item) => (
            <button key={item} type="button" className={filter === item ? "on" : ""} onClick={() => setFilter(item)}>{t(item)}</button>
          ))}
        </div>
        <div className="filters">
          <button type="button" className={layout === "grid" ? "on" : ""} onClick={() => setLayout("grid")}>
            <svg width="12" height="12" viewBox="0 0 16 16" fill="none" aria-hidden="true">
              <rect x="2.2" y="2.2" width="4.8" height="4.8" rx="1" stroke="currentColor" strokeWidth="1.4" />
              <rect x="9" y="2.2" width="4.8" height="4.8" rx="1" stroke="currentColor" strokeWidth="1.4" />
              <rect x="2.2" y="9" width="4.8" height="4.8" rx="1" stroke="currentColor" strokeWidth="1.4" />
              <rect x="9" y="9" width="4.8" height="4.8" rx="1" stroke="currentColor" strokeWidth="1.4" />
            </svg>
            <span>{t("grid")}</span>
          </button>
          <button type="button" className={layout === "list" ? "on" : ""} onClick={() => setLayout("list")}>
            <svg width="12" height="12" viewBox="0 0 16 16" fill="none" aria-hidden="true">
              <path d="M3 4.2h10M3 8h10M3 11.8h10" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
            </svg>
            <span>{t("list")}</span>
          </button>
        </div>
      </div>
      <div className={layout === "grid" ? "cards" : "rows"}>
        {items.map((item) => {
          const title = formatDisplayName(item, t("capture"));
          return (
            <article key={item.id} className={selected.includes(item.id) ? "on" : ""} onClick={(event) => toggle(item.id, event)}>
              <div className="card-media">
                <img src={imageSrc(item.file)} alt={title} loading="lazy" decoding="async" />
                {item.favorite && <span className="card-fav" aria-label={t("favorite")}>★</span>}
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
              <div className="card-body">
                <strong>{title}</strong>
                <div className="card-meta">
                  <span>{item.width > 0 && item.height > 0 ? `${item.width} × ${item.height}` : ""}</span>
                  <small>{formatWhen(item.createdAt)}</small>
                </div>
                {item.tags.length > 0 && (
                  <div className="card-tags">
                    {item.tags.map((tag) => <span key={tag} className="tag-chip">{tag}</span>)}
                  </div>
                )}
              </div>
            </article>
          );
        })}
        {items.length === 0 && (
          <div className="empty-note">
            <svg width="26" height="26" viewBox="0 0 24 24" fill="none" aria-hidden="true">
              <circle cx="11" cy="11" r="6.5" stroke="currentColor" strokeWidth="1.5" />
              <path d="m16 16 4.2 4.2" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
            </svg>
            <strong>{t("noResult")}</strong>
          </div>
        )}
      </div>
      {current && (
        <aside>
          <div className="aside-preview">
            <img src={imageSrc(current.file)} alt={formatDisplayName(current, t("capture"))} />
          </div>
          <div className="aside-meta">
            <span>{current.width > 0 && current.height > 0 ? `${current.width} × ${current.height}` : t("details")}</span>
            <span>{new Date(current.createdAt).toLocaleString()}</span>
          </div>
          <label>{t("rename")}<input value={current.name} onChange={(event) => {
            const name = event.target.value;
            setItems((rows) => rows.map((item) => item.id === current.id ? { ...item, name } : item));
          }} onBlur={() => void run(() => renameCapture(current.id, current.name))} /></label>
          <label>{t("tags")}<input value={current.tags.join(", ")} onChange={(event) => {
            const tags = event.target.value.split(",").map((tag) => tag.trim()).filter(Boolean);
            setItems((rows) => rows.map((item) => item.id === current.id ? { ...item, tags } : item));
          }} onBlur={() => void run(() => setTags(current.id, current.tags))} /></label>
          {current.ocrText && <p className="ocr">{current.ocrText}</p>}
          <div className="row">
            <button type="button" className="primary" onClick={() => void copyFile(current.file).then(() => setMessage(t("copied")))}>{t("copy")}</button>
            <button type="button" onClick={() => void run(() => setFavorite(current.id, !current.favorite))}>{current.favorite ? "★" : "☆"} {t("favorite")}</button>
            <button type="button" onClick={() => void pinFile(current.file, 80, 80).then(() => setMessage(t("pinned")))}>{t("pin")}</button>
            <button type="button" onClick={() => void openEditorRecord(current.id)}>{t("edit")}</button>
          </div>
        </aside>
      )}
      <footer>
        <div className="history-footer-left">
          <button type="button" className="danger" onClick={() => selected.length ? void run(() => deleteCaptures(selected)) : setMessage(t("selectSome"))}>{t("delete")}</button>
          <button type="button" onClick={() => selected.length ? void run(() => restoreCaptures(selected)) : setMessage(t("selectSome"))}>{t("restore")}</button>
          <button type="button" className="danger" onClick={() => void run(async () => {
            const trashed = await listHistory("", "deleted");
            if (trashed.length === 0) {
              setMessage(t("trashEmpty"));
              return;
            }
            await purgeDeleted();
            setMessage(t("trashCleared").replace("%s", String(trashed.length)));
          })}>{t("purge")}</button>
          <button type="button" onClick={() => void run(async () => {
            if (selected.length === 0) throw new Error(t("selectSome"));
            const dest = await pickDirectory();
            if (!dest) return;
            const count = await exportCaptures(selected, dest);
            setMessage(String(count));
          })}>{t("export")}</button>
        </div>
        <div className="history-footer-right">
          {selected.length > 0 && <span className="count-pill">{t("selectedCount").replace("%s", String(selected.length))}</span>}
          {message && <span className="muted">{message}</span>}
        </div>
      </footer>
    </main>
  );
}
