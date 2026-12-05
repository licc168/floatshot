import { useEffect, useRef, useState } from "react";
import {
  currentPreviewCard,
  editPreviewCard,
  hidePreviewCard,
  isTauri,
  onEvent,
  pickSavePath,
  pinPreviewCard,
  previewCardPng,
  revealPath,
  savePreviewCard,
  type PreviewCardInfo,
} from "../api";
import { useI18n } from "../i18n";
import { formatFilename } from "../lib/filename";

export function PreviewCard() {
  const { t, settings } = useI18n();
  const [info, setInfo] = useState<PreviewCardInfo | null>(null);
  const [thumbUrl, setThumbUrl] = useState("");
  const [hovered, setHovered] = useState(false);
  const timerRef = useRef(0);
  const urlRef = useRef("");

  async function refreshCard() {
    const next = await currentPreviewCard();
    if (!next) {
      setInfo(null);
      return;
    }
    const bytes = await previewCardPng();
    if (bytes && bytes.byteLength > 0) {
      const nextUrl = URL.createObjectURL(new Blob([bytes], { type: "image/png" }));
      if (urlRef.current) URL.revokeObjectURL(urlRef.current);
      urlRef.current = nextUrl;
      setThumbUrl(nextUrl);
    }
    setInfo(next);
  }

  useEffect(() => {
    let dead = false;
    let stop: (() => void) | undefined;
    void refreshCard();
    onEvent("preview-show", () => {
      if (!dead) void refreshCard();
    }).then((unlisten) => {
      if (dead) unlisten();
      else stop = unlisten;
    }).catch(() => undefined);
    return () => {
      dead = true;
      stop?.();
      window.clearTimeout(timerRef.current);
      if (urlRef.current) URL.revokeObjectURL(urlRef.current);
    };
  }, []);

  useEffect(() => {
    window.clearTimeout(timerRef.current);
    if (!info || hovered) return;
    timerRef.current = window.setTimeout(() => {
      void hidePreviewCard();
    }, 5000);
    return () => window.clearTimeout(timerRef.current);
  }, [info, hovered]);

  if (!info) return <div className="preview-card empty" />;

  async function handleSave() {
    if (!info) return;
    const filename = formatFilename(settings.filenameTemplate, {
      width: info.width,
      height: info.height,
    });
    if (settings.quickSave && settings.saveDir.trim() && isTauri()) {
      await savePreviewCard("");
      await hidePreviewCard();
      return;
    }
    const dest = await pickSavePath(filename);
    if (dest) {
      await savePreviewCard(dest);
      await hidePreviewCard();
    }
  }

  return (
    <div
      className="preview-card"
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onContextMenu={(event) => {
        event.preventDefault();
        void hidePreviewCard();
      }}
    >
      <div className="preview-thumb">
        {thumbUrl && <img src={thumbUrl} alt="" draggable={false} />}
        <span className="preview-badge">
          {info.action === "save" ? t("saved") : t("copied")} · {info.width}×{info.height}
        </span>
        <button className="preview-close" title={t("cancel")} onClick={() => void hidePreviewCard()}>×</button>
      </div>
      <div className="preview-actions">
        <button onClick={() => void editPreviewCard()}>{t("annotate")}</button>
        <button onClick={() => void pinPreviewCard()}>{t("pin")}</button>
        {info.savedPath ? (
          <button className="primary" onClick={() => void revealPath(info.savedPath!)}>{t("openFolder")}</button>
        ) : (
          <button className="primary" onClick={() => void handleSave()}>{t("save")}</button>
        )}
      </div>
    </div>
  );
}
