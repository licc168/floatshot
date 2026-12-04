import { lazy, Suspense } from "react";
import { I18nProvider } from "./i18n";
import { Home } from "./views/Home";
import "./styles.css";

function viewName(): string {
  const query = new URLSearchParams(window.location.search).get("view");
  if (query) return query;
  const injected = (window as Window & { __SHOTLET_VIEW__?: string }).__SHOTLET_VIEW__;
  return injected || "home";
}

const INITIAL_VIEW = viewName();
if (typeof document !== "undefined" && !document.documentElement.dataset.view) {
  document.documentElement.dataset.view = INITIAL_VIEW;
}
const overlayChunk = INITIAL_VIEW === "overlay" ? import("./views/Overlay") : null;
const pinChunk = INITIAL_VIEW === "pin" ? import("./views/Pin") : null;

const Editor = lazy(() => import("./views/Editor").then((m) => ({ default: m.Editor })));
const History = lazy(() => import("./views/History").then((m) => ({ default: m.History })));
const Overlay = lazy(() => (overlayChunk ?? import("./views/Overlay")).then((m) => ({ default: m.Overlay })));
const Pin = lazy(() => (pinChunk ?? import("./views/Pin")).then((m) => ({ default: m.Pin })));
const PreviewCard = lazy(() => import("./views/PreviewCard").then((m) => ({ default: m.PreviewCard })));
const Recorder = lazy(() => import("./views/Recorder").then((m) => ({ default: m.Recorder })));
const ScrollChrome = lazy(() => import("./views/ScrollChrome").then((m) => ({ default: m.ScrollChrome })));
const SettingsView = lazy(() => import("./views/Settings").then((m) => ({ default: m.SettingsView })));

export default function App() {
  const view = viewName();
  return (
    <I18nProvider>
      <Suspense fallback={null}>
        {view === "overlay" && <Overlay />}
        {view === "history" && <History />}
        {view === "settings" && <SettingsView />}
        {view === "editor" && <Editor />}
        {view === "pin" && <Pin />}
        {view === "preview" && <PreviewCard />}
        {view === "recorder" && <Recorder />}
        {view === "scroll" && <ScrollChrome />}
        {view === "home" && <Home />}
      </Suspense>
    </I18nProvider>
  );
}
