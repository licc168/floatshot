import { useEffect, useLayoutEffect, useState } from "react";
import { closeCurrentWindow, dragCurrentWindow, listAiModels, minimizeCurrentWindow, pickDirectory, previewWindowTheme, revealPath, storageDir, testAi } from "../api";
import { parseBeautifyConfig } from "../editor/beautify";
import { useI18n } from "../i18n";
import { AI_PRESETS } from "../lib/ai";
import { formatFilename } from "../lib/filename";
import { shortcutLabel } from "../lib/shortcut";
import type { Settings } from "../types";

const FIELDS = [
  "captureShortcut",
  "captureCopyShortcut",
  "windowShortcut",
  "repeatShortcut",
  "pinShortcut",
  "hidePinsShortcut",
  "pinGroupShortcut",
  "historyShortcut",
] as const;

export function SettingsView() {
  const { t, settings, theme, update } = useI18n();
  const [draft, setDraft] = useState<Settings>(settings);
  const [recording, setRecording] = useState<typeof FIELDS[number] | null>(null);
  const [folder, setFolder] = useState("");
  const [message, setMessage] = useState("");
  const [testing, setTesting] = useState(false);
  const [aiMessage, setAiMessage] = useState("");
  const [tab, setTab] = useState<"general" | "capture" | "ai">("general");
  const [models, setModels] = useState<string[]>([]);
  const [loadingModels, setLoadingModels] = useState(false);

  useEffect(() => setDraft(settings), [settings]);
  useEffect(() => { storageDir().then(setFolder).catch(() => setFolder("")); }, []);
  useLayoutEffect(() => {
    const resolved = draft.theme === "light" || draft.theme === "dark"
      ? draft.theme
      : (window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light");
    document.documentElement.dataset.theme = resolved;
    void previewWindowTheme(draft.theme);
    return () => {
      document.documentElement.dataset.theme = theme;
      void previewWindowTheme(settings.theme);
    };
  }, [draft.theme, theme, settings.theme]);

  useEffect(() => {
    const endpoint = draft.aiEndpoint.trim();
    const key = draft.aiApiKey.trim();
    const local = draft.aiProvider === "ollama" || /localhost|127\.0\.0\.1/.test(endpoint);
    if (!endpoint || (!key && !local)) {
      setModels([]);
      return;
    }
    let cancel = false;
    const timer = window.setTimeout(() => {
      setLoadingModels(true);
      void listAiModels({
        provider: draft.aiProvider,
        endpoint: draft.aiEndpoint,
        apiKey: draft.aiApiKey,
        model: draft.aiModel,
      }).then((names) => {
        if (cancel) return;
        setModels(names);
        setDraft((current) => current.aiModel || !names[0] ? current : { ...current, aiModel: names[0] });
      }).catch((error: unknown) => {
        if (cancel) return;
        setModels([]);
        setAiMessage(error instanceof Error ? error.message : String(error));
      }).finally(() => {
        if (!cancel) setLoadingModels(false);
      });
    }, 400);
    return () => {
      cancel = true;
      window.clearTimeout(timer);
    };
  }, [draft.aiApiKey, draft.aiEndpoint, draft.aiProvider]);

  useEffect(() => {
    if (!recording) return;
    const field = recording;
    function onKey(event: KeyboardEvent) {
      event.preventDefault();
      if (event.key === "Escape") {
        setRecording(null);
        return;
      }
      const parts: string[] = [];
      if (event.ctrlKey) parts.push("Control");
      if (event.altKey) parts.push("Alt");
      if (event.shiftKey) parts.push("Shift");
      if (event.metaKey) parts.push("Super");
      if (["Control", "Alt", "Shift", "Meta"].includes(event.key)) return;
      const key = event.code.startsWith("Key") || event.code.startsWith("Digit") || event.code.startsWith("F")
        ? event.code
        : event.code;
      if (parts.length === 0 && !key.startsWith("F")) return;
      parts.push(key);
      setDraft((current) => ({ ...current, [field]: parts.join("+") }));
      setRecording(null);
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [recording]);

  const labels = {
    captureShortcut: t("captureHotkey"),
    captureCopyShortcut: t("captureCopyHotkey"),
    windowShortcut: t("windowHotkey"),
    repeatShortcut: t("repeatHotkey"),
    pinShortcut: t("pinHotkey"),
    hidePinsShortcut: t("hidePinsHotkey"),
    pinGroupShortcut: t("pinGroupHotkey"),
    historyShortcut: t("historyHotkey"),
  };

  const modelChoices = draft.aiModel && !models.includes(draft.aiModel) ? [draft.aiModel, ...models] : models;
  const beautifyDefault = parseBeautifyConfig(draft.defaultBeautify);
  const dirty = JSON.stringify(draft) !== JSON.stringify(settings);

  return (
    <main className="settings">
      <header
        className="settings-top"
        onPointerDown={(event) => {
          if (!(event.target as HTMLElement).closest("button")) void dragCurrentWindow();
        }}
      >
        <div className="home-brand">
          <span className="home-logo" aria-hidden="true">
            <svg width="14" height="14" viewBox="0 0 16 16" fill="none">
              <path d="M5.2 2.5H3.5a1 1 0 0 0-1 1v1.7M10.8 2.5h1.7a1 1 0 0 1 1 1v1.7M5.2 13.5H3.5a1 1 0 0 1-1-1v-1.7M10.8 13.5h1.7a1 1 0 0 0 1-1v-1.7" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
              <rect x="5.5" y="5.5" width="5" height="5" rx="1.2" stroke="currentColor" strokeWidth="1.4" />
            </svg>
          </span>
          <div className="home-brand-text">
            <strong>FloatShot · {t("settings")}</strong>
          </div>
        </div>
        <div className="home-chrome">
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
      <div className="settings-tabs">
        <button className={tab === "general" ? "on" : ""} onClick={() => setTab("general")}>{t("general")}</button>
        <button className={tab === "capture" ? "on" : ""} onClick={() => setTab("capture")}>{t("captureTab")}</button>
        <button className={tab === "ai" ? "on" : ""} onClick={() => setTab("ai")}>{t("ai")}</button>
      </div>
      <div className="settings-body">
        {tab === "general" && <>
          <section className="panel">
            <div className="pair">
              <label>{t("theme")}
                <div className="seg-control" role="radiogroup" aria-label={t("theme")}>
                  {(["auto", "light", "dark"] as const).map((mode) => (
                    <button
                      key={mode}
                      type="button"
                      className={draft.theme === mode ? "on" : ""}
                      aria-pressed={draft.theme === mode}
                      onClick={() => { setDraft({ ...draft, theme: mode }); setMessage(""); }}
                    >
                      {t(mode)}
                    </button>
                  ))}
                </div>
              </label>
              <label>{t("language")}
                <div className="seg-control" role="radiogroup" aria-label={t("language")}>
                  {([
                    ["auto", t("auto")],
                    ["zh", "中文"],
                    ["en", "EN"],
                  ] as const).map(([code, label]) => (
                    <button
                      key={code}
                      type="button"
                      className={draft.language === code ? "on" : ""}
                      aria-pressed={draft.language === code}
                      onClick={() => { setDraft({ ...draft, language: code }); setMessage(""); }}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </label>
            </div>
          </section>
          <section className="panel">
            <h2>{t("hotkeys")}</h2>
            <div className="hotkeys">
              {FIELDS.map((field) => {
                const value = shortcutLabel(draft[field]);
                const isRecording = recording === field;
                return (
                  <div className="hotkey" key={field}>
                    <span>{labels[field]}</span>
                    <button
                      type="button"
                      className={isRecording ? "on key" : value ? "key" : "key empty"}
                      onClick={() => setRecording(field)}
                    >
                      {isRecording ? t("press") : (value || t("unset"))}
                    </button>
                    <button type="button" className="ghost" onClick={() => { setDraft({ ...draft, [field]: "" }); setMessage(""); }}>{t("clear")}</button>
                  </div>
                );
              })}
            </div>
          </section>
          <section className="panel">
            <h2>{t("storage")}</h2>
            <div className="row">
              <input style={{ flex: 1 }} value={draft.storageDir} placeholder={folder} onChange={(event) => { setDraft({ ...draft, storageDir: event.target.value }); setMessage(""); }} />
              <button onClick={() => void revealPath(draft.storageDir.trim() || folder)}>{t("openFolder")}</button>
            </div>
          </section>
        </>}
        {tab === "capture" && <>
          <section className="panel">
            <h2>{t("saveDir")}</h2>
            <div className="row">
              <input style={{ flex: 1 }} value={draft.saveDir} placeholder={folder} onChange={(event) => { setDraft({ ...draft, saveDir: event.target.value }); setMessage(""); }} />
              <button onClick={() => {
                void pickDirectory().then((picked) => {
                  if (picked) {
                    setDraft((current) => ({ ...current, saveDir: picked }));
                    setMessage("");
                  }
                });
              }}>{t("browse")}</button>
            </div>
            <label className="check-row">
              <input type="checkbox" checked={draft.quickSave} onChange={(event) => { setDraft({ ...draft, quickSave: event.target.checked }); setMessage(""); }} />
              <span>{t("quickSave")}</span>
            </label>
          </section>
          <section className="panel">
            <h2>{t("filenameTemplate")}</h2>
            <input value={draft.filenameTemplate} spellCheck={false} onChange={(event) => { setDraft({ ...draft, filenameTemplate: event.target.value }); setMessage(""); }} />
            <div className="chips">
              {["{date}", "{time}", "{datetime}", "{width}", "{height}"].map((token) => (
                <button key={token} onClick={() => { setDraft((current) => ({ ...current, filenameTemplate: `${current.filenameTemplate}${token}` })); setMessage(""); }}>{token}</button>
              ))}
            </div>
            <p className="hint">{t("filenameHint")}</p>
            <p className="path">{formatFilename(draft.filenameTemplate, { width: 1280, height: 720 })}</p>
          </section>
          <section className="panel">
            <h2>{t("previewCorner")}</h2>
            <label className="check-row">
              <input type="checkbox" checked={draft.previewCard} onChange={(event) => { setDraft({ ...draft, previewCard: event.target.checked }); setMessage(""); }} />
              <span>{t("previewCard")}</span>
            </label>
            <div className="corner-grid" role="radiogroup" aria-label={t("previewCorner")}>
              {([
                ["tl", "cornerTL"],
                ["tr", "cornerTR"],
                ["bl", "cornerBL"],
                ["br", "cornerBR"],
              ] as const).map(([corner, labelKey]) => (
                <button
                  key={corner}
                  type="button"
                  disabled={!draft.previewCard}
                  className={draft.previewCorner === corner ? "corner-btn on" : "corner-btn"}
                  aria-pressed={draft.previewCorner === corner}
                  onClick={() => { setDraft({ ...draft, previewCorner: corner }); setMessage(""); }}
                >
                  <span className={`corner-mark ${corner}`} aria-hidden="true" />
                  <span>{t(labelKey)}</span>
                </button>
              ))}
            </div>
          </section>
          <section className="panel">
            <h2>{t("defaultBeautify")}</h2>
            <div className="row" style={{ alignItems: "center", justifyContent: "space-between" }}>
              <span className="hint">{beautifyDefault.enabled ? t("beautifyOn") : t("beautifyOff")}</span>
              {beautifyDefault.enabled && (
                <button onClick={() => { setDraft({ ...draft, defaultBeautify: "" }); setMessage(""); }}>{t("reset")}</button>
              )}
            </div>
          </section>
        </>}
        {tab === "ai" && <section className="panel">
          <h2>{t("ai")}</h2>
          <div className="pair">
            <label>{t("aiProvider")}
              <select value={draft.aiProvider} onChange={(event) => {
                const provider = event.target.value;
                const preset = AI_PRESETS.find((item) => item.id === provider);
                setDraft({
                  ...draft,
                  aiProvider: provider,
                  aiEndpoint: preset?.endpoint ?? "",
                  aiModel: preset?.model ?? "",
                });
                setAiMessage("");
                setMessage("");
              }}>
                {AI_PRESETS.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}
              </select>
            </label>
            <label>{t("aiModel")}
              {modelChoices.length > 0 ? (
                <select value={draft.aiModel} onChange={(event) => { setDraft({ ...draft, aiModel: event.target.value }); setMessage(""); }}>
                  {modelChoices.map((id) => <option key={id} value={id}>{id}</option>)}
                </select>
              ) : (
                <input value={draft.aiModel} spellCheck={false} placeholder={loadingModels ? t("aiModelsLoading") : "grok-4.7-build-fast"} onChange={(event) => { setDraft({ ...draft, aiModel: event.target.value }); setMessage(""); }} />
              )}
            </label>
          </div>
          <label>{t("aiEndpoint")}
            <input value={draft.aiEndpoint} spellCheck={false} placeholder="https://api.example.com/v1" onChange={(event) => { setDraft({ ...draft, aiEndpoint: event.target.value }); setMessage(""); }} />
          </label>
          <label>{t("aiKey")}
            <input type="password" value={draft.aiApiKey} autoComplete="off" spellCheck={false} onChange={(event) => { setDraft({ ...draft, aiApiKey: event.target.value }); setMessage(""); }} />
          </label>
          <p className="hint">{loadingModels ? t("aiModelsLoading") : t("aiHint")}</p>
          <div className="row">
            <button disabled={testing} onClick={() => {
              setTesting(true);
              setAiMessage("");
              void testAi({
                provider: draft.aiProvider,
                endpoint: draft.aiEndpoint,
                apiKey: draft.aiApiKey,
                model: draft.aiModel,
              }).then((text) => setAiMessage(text)).catch((error: unknown) => {
                setAiMessage(error instanceof Error ? error.message : String(error));
              }).finally(() => setTesting(false));
            }}>{testing ? t("aiTesting") : t("aiTest")}</button>
            {aiMessage && <span className="muted">{aiMessage}</span>}
          </div>
        </section>}
      </div>
      <footer className="savebar">
        <span className={message ? "save-status" : dirty ? "save-status dirty" : "save-status muted"}>
          {message || (dirty ? t("unsaved") : "")}
        </span>
        <button className="primary" onClick={() => {
          update(draft).then(() => setMessage(t("saved"))).catch((error: unknown) => {
            setMessage(error instanceof Error ? error.message : String(error));
          });
        }}>{t("saveSettings")}</button>
      </footer>
    </main>
  );
}
