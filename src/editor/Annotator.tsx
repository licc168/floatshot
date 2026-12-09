import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { isDoubleClick } from "../lib/pin";
import { contains, isDragGlitch, normalize, nudgeRectSize, snapRect, square, type Rect } from "../lib/selection";
import { useI18n } from "../i18n";
import { ocrLines, ocrPng, tracePage, translateEnglishToChinese, type ShotImage } from "../api";
import { hasChinese, parseNumberedTranslation, plainTranslation, replacementLayers, runInOrder, type LineBox } from "./replaceText";
import { BEAUTIFY_BACKGROUNDS, BEAUTIFY_HEADER_HEIGHT, BEAUTIFY_PADDING_RANGE, BEAUTIFY_RADIUS_RANGE, beautifyBackgroundCss, parseBeautifyConfig, type BeautifyConfig } from "./beautify";
import { dockToolbar, type Dock } from "./dock";
import { previewScale, renderPng, renderRgba, renderScene } from "./draw";
import { appendStrokePoint, COLORS, cycleSelectedLayer, duplicateLayer, hitTest, layerBounds, MAX_FONT, MIN_FONT, moveLayer, parseLayers, renumberBadges, resizeBox, resizeTextLayer, snapAngle45, uid, type Layer, type MosaicMode, type MosaicShape, type TextBgStyle } from "./model";

type Tool = "select" | "rect" | "ellipse" | "arrow" | "brush" | "mosaic" | "highlight" | "spotlight" | "text" | "number" | "watermark";
type TextDraft = { id?: string; x: number; y: number; value: string };
type Action = "copy" | "save" | "pin" | "ocr";

type Props = {
  image: ShotImage;
  selection: Rect;
  onSelectionChange?: (rect: Rect) => void;
  onResetSelection?: () => void;
  editableSelection?: boolean;
  mode: "capture" | "editor";
  initialDocument?: string;
  desktop?: boolean;
  onClose: () => void;
  onAction: (
    action: Action,
    png: string,
    base: string,
    layers: Layer[],
    pngBytes: Uint8Array<ArrayBuffer>,
    baseBytes: Uint8Array<ArrayBuffer>,
    ocrText?: string,
  ) => Promise<string | void>;
  onPlainCopy?: (selection: Rect) => Promise<boolean>;
  onPlainPin?: (selection: Rect) => Promise<boolean>;
  onLivePin?: (selection: Rect) => Promise<boolean>;
  onAnnotatedPin?: (pixels: Uint8ClampedArray<ArrayBuffer>, width: number, height: number, selection: Rect, layers: Layer[]) => Promise<boolean>;
  onScroll?: () => void;
  onRecord?: () => void;
  onRotate?: (layers: Layer[]) => void;
  onCrop?: (rect: Rect) => void;
};

const TOOLS: Tool[] = ["rect", "ellipse", "arrow", "brush", "mosaic", "highlight", "spotlight", "text", "number", "watermark", "select"];
const TOOL_LABEL: Record<Tool, string> = {
  rect: "R",
  ellipse: "O",
  arrow: "A",
  brush: "P",
  mosaic: "M",
  highlight: "H",
  spotlight: "S",
  text: "T",
  number: "N",
  watermark: "W",
  select: "V",
};
const TOOL_KEY: Record<string, Tool> = {
  r: "rect",
  o: "ellipse",
  a: "arrow",
  p: "brush",
  m: "mosaic",
  h: "highlight",
  s: "spotlight",
  t: "text",
  n: "number",
  w: "watermark",
  v: "select",
};
const MAX_UNDO = 200;
const CAPTURE_DOUBLE_CLICK_MS = 500;
const CAPTURE_DOUBLE_CLICK_DIST = 48;
const NEW_SELECTION_SLOP = 6;

// WebView2 drops a canvas update made after paint until the next mouse move.
// Reading one pixel forces the frame through. Other WebViews do not need it,
// and the read stalls the GPU pipeline on every drag frame.
const needsCanvasFlush = typeof navigator !== "undefined" && /Edg\//i.test(navigator.userAgent);

export function Annotator(props: Props) {
  const { t, settings, update } = useI18n();
  const stageRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const barRef = useRef<HTMLDivElement>(null);
  const subRef = useRef<HTMLDivElement>(null);
  const barBox = useRef({ w: 720, h: 44 });
  const subBox = useRef({ w: 0, h: 0 });
  const dockInput = useRef({ selection: props.selection, imageW: props.image.naturalWidth, imageH: props.image.naturalHeight });
  dockInput.current = { selection: props.selection, imageW: props.image.naturalWidth, imageH: props.image.naturalHeight };
  const [frame, setFrame] = useState({ w: 0, h: 0 });
  const [dock, setDock] = useState<Dock | null>(null);
  const [tool, setTool] = useState<Tool>("select");
  const [color, setColor] = useState(COLORS[0]);
  const [highlightColor, setHighlightColor] = useState("#facc15");
  const [thickness, setThickness] = useState(4);
  const [filled, setFilled] = useState(false);
  const [fontSize, setFontSize] = useState(24);
  const [textBg, setTextBg] = useState<TextBgStyle>("none");
  const [block, setBlock] = useState(12);
  const [radius, setRadius] = useState(18);
  const [mosaicMode, setMosaicMode] = useState<MosaicMode>("pixelate");
  const [mosaicShape, setMosaicShape] = useState<MosaicShape>("rect");
  const [ellipseHighlight, setEllipseHighlight] = useState(false);
  const [watermark, setWatermark] = useState("FloatShot");
  const [beautify, setBeautify] = useState<BeautifyConfig>(() => parseBeautifyConfig(settings.defaultBeautify));
  const [beautifyOpen, setBeautifyOpen] = useState(false);
  const [layers, setLayers] = useState<Layer[]>(() => parseLayers(props.initialDocument ?? "[]"));
  const [undo, setUndo] = useState<Layer[][]>([]);
  const [redo, setRedo] = useState<Layer[][]>([]);
  const [selected, setSelected] = useState<string | null>(null);
  const [draft, setDraft] = useState<Layer | null>(null);
  const draftRef = useRef<Layer | null>(null);
  const [textDraft, setTextDraft] = useState<TextDraft | null>(null);
  const [busy, setBusy] = useState(false);
  const [ocrEngine, setOcrEngine] = useState<"local" | "ai">("local");
  const [note, setNote] = useState("");
  const [ocrText, setOcrText] = useState("");
  const [cropping, setCropping] = useState(false);
  const [crop, setCrop] = useState<Rect | null>(null);
  const drag = useRef<{ kind: string; id?: string; handle?: string; start: { x: number; y: number }; last: { x: number; y: number }; origin: Layer | null; box: Rect | null } | null>(null);
  const layersRef = useRef(layers);
  const selectedRef = useRef(selected);
  const fontSizeRef = useRef(fontSize);
  const colorRef = useRef(color);
  const highlightColorRef = useRef(highlightColor);
  const textBgRef = useRef(textBg);
  const beautifyRef = useRef(beautify);
  const textDraftRef = useRef(textDraft);
  const textAreaRef = useRef<HTMLTextAreaElement>(null);
  const caretRef = useRef({ start: 0, end: 0 });
  const keepTextFocus = useRef(false);
  const fontAtDown = useRef<number | null>(null);
  const sliderAtDown = useRef<Layer[] | null>(null);
  const toolRef = useRef(tool);
  const thicknessRef = useRef(thickness);
  const blockRef = useRef(block);
  const wheelArmed = useRef(false);
  const wheelTimer = useRef(0);
  const tuneRef = useRef<(direction: number) => void>(() => {});
  const watermarkAtFocus = useRef<string | null>(null);
  const lastPointerDown = useRef<{ time: number; x: number; y: number } | null>(null);
  type MoveSnapshot = { clientX: number; clientY: number; buttons: number; shiftKey: boolean };
  const pendingMove = useRef<MoveSnapshot | null>(null);
  const moveRaf = useRef(0);
  const framedSelection = useRef(props.selection);
  if (props.selection.w >= 4 && props.selection.h >= 4) framedSelection.current = props.selection;
  layersRef.current = layers;
  draftRef.current = draft;
  selectedRef.current = selected;
  fontSizeRef.current = fontSize;
  colorRef.current = color;
  highlightColorRef.current = highlightColor;
  textBgRef.current = textBg;
  beautifyRef.current = beautify;
  toolRef.current = tool;
  thicknessRef.current = thickness;
  blockRef.current = block;
  textDraftRef.current = textDraft;
  const editingId = textDraft?.id;

  function commitDraft(next: Layer | null) {
    draftRef.current = next;
    setDraft(next);
  }

  const shown = useMemo(() => {
    const visible = editingId ? layers.filter((layer) => layer.id !== editingId) : layers;
    return draft ? [...visible, draft] : visible;
  }, [layers, draft, editingId]);
  const paintCanvas = shown.length > 0 || beautify.enabled;

  useLayoutEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;
    const measure = () => {
      const rect = stage.getBoundingClientRect();
      setFrame((prev) => (prev.w === rect.width && prev.h === rect.height ? prev : { w: rect.width, h: rect.height }));
      if (!props.desktop || rect.width < 2 || rect.height < 2) return;
      const maxWidth = Math.max(1, rect.width - 16);
      const bar = barRef.current;
      if (bar) {
        const next = fittedBox(bar, maxWidth);
        if (next.w >= 8 && next.h >= 8) barBox.current = next;
      }
      const sub = subRef.current;
      subBox.current = sub ? fittedBox(sub, maxWidth) : { w: 0, h: 0 };
      placeDock(rect);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(stage);
    return () => observer.disconnect();
  }, [tool, selected, beautifyOpen, beautify.enabled, props.mode, props.desktop, props.image.naturalWidth, props.image.naturalHeight]);

  useLayoutEffect(() => {
    const stage = stageRef.current;
    if (!props.desktop || !stage) return;
    placeDock(stage.getBoundingClientRect());
  }, [props.desktop, props.selection, props.image.naturalWidth, props.image.naturalHeight]);

  function placeDock(rect: { width: number; height: number }) {
    if (rect.width < 2 || rect.height < 2) return;
    const input = dockInput.current;
    const sx = rect.width / Math.max(input.imageW, 1);
    const sy = rect.height / Math.max(input.imageH, 1);
    const sel = input.selection;
    const next = dockToolbar(sel.x * sx, sel.y * sy, sel.w * sx, sel.h * sy, rect.width, rect.height, barBox.current.w, barBox.current.h, subBox.current.h);
    setDock((prev) => (prev && sameDock(prev, next) ? prev : next));
  }

  useLayoutEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    if (!paintCanvas) {
      canvas.width = 1;
      canvas.height = 1;
      return;
    }
    const rect = canvas.getBoundingClientRect();
    const viewScale = previewScale(props.selection.w, props.selection.h, rect.width, rect.height, window.devicePixelRatio);
    try {
      renderScene(ctx, props.image, props.selection, shown, viewScale, beautify.enabled);
      if (needsCanvasFlush) ctx.getImageData(0, 0, 1, 1);
    } catch (error) {
      console.error(error);
    }
  }, [props.image, props.selection, shown, paintCanvas, beautify.enabled, frame.w, frame.h]);

  function push(next: Layer[]) {
    const previous = layersRef.current;
    layersRef.current = next;
    setUndo((stack) => [...stack.slice(-(MAX_UNDO - 1)), previous]);
    setRedo([]);
    setLayers(next);
  }

  function rememberSlider() {
    sliderAtDown.current = layersRef.current;
  }

  function commitSlider() {
    const previous = sliderAtDown.current;
    sliderAtDown.current = null;
    if (!previous || previous === layersRef.current) return;
    setUndo((stack) => [...stack.slice(-(MAX_UNDO - 1)), previous]);
    setRedo([]);
  }

  function choose(id: string | null, size?: number) {
    selectedRef.current = id;
    setSelected(id);
    if (size == null) return;
    fontSizeRef.current = size;
    setFontSize(size);
  }

  function changeColor(next: string) {
    const selectedItem = layersRef.current.find((item) => item.id === selectedRef.current) ?? null;
    const isHighlight = selectedItem?.type === "highlight" || (!selectedItem && toolRef.current === "highlight");
    if (isHighlight) {
      highlightColorRef.current = next;
      setHighlightColor(next);
    } else {
      colorRef.current = next;
      setColor(next);
    }
    if (textDraftRef.current) return;
    const updated = layersRef.current.map((item) => {
      if (toolRef.current === "watermark" && item.type === "watermark" && item.color !== next) return { ...item, color: next };
      if (item.id !== selectedRef.current) return item;
      if (item.type === "rect" || item.type === "ellipse" || item.type === "arrow" || item.type === "brush" || item.type === "text" || item.type === "number") {
        return item.color === next ? item : { ...item, color: next };
      }
      if (item.type === "highlight") {
        return item.color === next ? item : { ...item, color: next };
      }
      if (item.type === "mosaic" && item.mode === "solid") {
        return item.color === next ? item : { ...item, color: next };
      }
      return item;
    });
    if (updated.some((item, index) => item !== layersRef.current[index])) push(updated);
  }

  function changeThickness(next: number) {
    thicknessRef.current = next;
    setThickness(next);
    const id = selectedRef.current;
    if (!id) return;
    setLayers((items) => {
      let changed = false;
      const updated = items.map((item) => {
        if (item.id !== id || !("thickness" in item) || item.thickness === next) return item;
        changed = true;
        return { ...item, thickness: next };
      });
      if (!changed) return items;
      layersRef.current = updated;
      return updated;
    });
  }

  function changeFilled(next: boolean) {
    setFilled(next);
    const id = selectedRef.current;
    if (!id) return;
    const updated = layersRef.current.map((item) => {
      if (item.id !== id || (item.type !== "rect" && item.type !== "ellipse")) return item;
      return { ...item, filled: next, translucent: next ? true : undefined };
    });
    if (updated.some((item, index) => item !== layersRef.current[index])) push(updated);
  }

  function changeTextBg(next: TextBgStyle) {
    textBgRef.current = next;
    setTextBg(next);
    const id = selectedRef.current;
    if (!id || textDraftRef.current?.id === id) return;
    const updated = layersRef.current.map((item) => {
      if (item.id !== id || item.type !== "text" || (item.bg ?? "none") === next) return item;
      return { ...item, bg: next };
    });
    if (updated.some((item, index) => item !== layersRef.current[index])) push(updated);
  }

  function changeBlock(next: number) {
    blockRef.current = next;
    setBlock(next);
    const id = selectedRef.current;
    if (!id) return;
    setLayers((items) => {
      let changed = false;
      const updated = items.map((item) => {
        if (item.id !== id || item.type !== "mosaic" || item.block === next) return item;
        changed = true;
        return { ...item, block: next };
      });
      if (!changed) return items;
      layersRef.current = updated;
      return updated;
    });
  }

  function changeMosaicMode(next: MosaicMode) {
    setMosaicMode(next);
    const id = selectedRef.current;
    if (!id) return;
    const updated = layersRef.current.map((item) => {
      if (item.id !== id || item.type !== "mosaic" || (item.mode ?? "pixelate") === next) return item;
      return { ...item, mode: next, color: item.color ?? colorRef.current };
    });
    if (updated.some((item, index) => item !== layersRef.current[index])) push(updated);
  }

  function setHighlightEllipse(ellipse: boolean) {
    setEllipseHighlight(ellipse);
    const id = selectedRef.current;
    const updated = layersRef.current.map((item) => {
      if (item.type !== "highlight" || item.id !== id || item.ellipse === ellipse) return item;
      return { ...item, ellipse };
    });
    if (updated.some((item, index) => item !== layersRef.current[index])) push(updated);
  }

  function patchWatermarkText(text: string) {
    setLayers((items) => {
      let changed = false;
      const updated = items.map((item) => {
        if (item.type !== "watermark" || item.text === text) return item;
        changed = true;
        return { ...item, text };
      });
      if (!changed) return items;
      layersRef.current = updated;
      return updated;
    });
  }

  function rememberWatermarkText() {
    const mark = layersRef.current.find((item) => item.type === "watermark");
    watermarkAtFocus.current = mark?.type === "watermark" ? mark.text : null;
  }

  function commitWatermarkText() {
    const previous = watermarkAtFocus.current;
    watermarkAtFocus.current = null;
    if (previous == null) return;
    const mark = layersRef.current.find((item) => item.type === "watermark");
    if (!mark || mark.type !== "watermark" || mark.text === previous) return;
    const reverted = layersRef.current.map((item) => item.type === "watermark" ? { ...item, text: previous } : item);
    setUndo((stack) => [...stack.slice(-(MAX_UNDO - 1)), reverted]);
    setRedo([]);
  }

  function changeFontSize(next: number) {
    fontSizeRef.current = next;
    setFontSize(next);
    setLayers((items) => {
      let changed = false;
      const updated = items.map((item) => {
        if (tool === "watermark" && item.type === "watermark" && item.size !== next) {
          changed = true;
          return { ...item, size: next };
        }
        if (tool !== "watermark" && item.type === "text" && item.id === selectedRef.current && item.id !== textDraftRef.current?.id && item.size !== next) {
          changed = true;
          return { ...item, size: next };
        }
        return item;
      });
      if (!changed) return items;
      layersRef.current = updated;
      return updated;
    });
  }

  function rememberFontSize() {
    fontAtDown.current = fontSizeRef.current;
  }

  function restoreLayers(next: Layer[]) {
    layersRef.current = next;
    setLayers(next);
    const current = next.find((item) => item.id === selectedRef.current);
    const sized = current?.type === "text" ? current : tool === "watermark" ? next.find((item) => item.type === "watermark") : null;
    if (!sized || (sized.type !== "text" && sized.type !== "watermark")) return;
    fontSizeRef.current = sized.size;
    setFontSize(sized.size);
  }

  function commitFontSize() {
    const previous = fontAtDown.current;
    fontAtDown.current = null;
    const currentSize = fontSizeRef.current;
    if (previous == null || previous === currentSize) {
      releaseTextFocus();
      return;
    }
    const id = selectedRef.current;
    const mark = tool === "watermark";
    const current = layersRef.current;
    const reverted = current.map((item) => {
      if (mark && item.type === "watermark") return { ...item, size: previous };
      if (!mark && item.id === id && item.type === "text") return { ...item, size: previous };
      return item;
    });
    if (!reverted.every((item, index) => item === current[index])) {
      setUndo((stack) => [...stack.slice(-(MAX_UNDO - 1)), reverted]);
      setRedo([]);
    }
    releaseTextFocus();
  }

  function holdTextFocus() {
    if (textDraftRef.current) keepTextFocus.current = true;
  }

  function rememberCaret(area: HTMLTextAreaElement) {
    caretRef.current = { start: area.selectionStart ?? 0, end: area.selectionEnd ?? 0 };
  }

  function focusText() {
    const area = textAreaRef.current;
    if (!area || !textDraftRef.current) return;
    if (document.activeElement === area) return;
    area.focus();
    const caret = caretRef.current;
    area.setSelectionRange(caret.start, caret.end);
  }

  function releaseTextFocus() {
    if (!keepTextFocus.current) return;
    keepTextFocus.current = false;
    focusText();
  }

  function toImage(event: { clientX: number; clientY: number }) {
    const stage = stageRef.current;
    if (!stage) return { x: 0, y: 0 };
    const rect = stage.getBoundingClientRect();
    return {
      x: ((event.clientX - rect.left) / rect.width) * props.image.naturalWidth,
      y: ((event.clientY - rect.top) / rect.height) * props.image.naturalHeight,
    };
  }

  function scale() {
    const stage = stageRef.current;
    if (!stage) return 1;
    return stage.getBoundingClientRect().width / props.image.naturalWidth;
  }

  function onPointerDown(event: React.PointerEvent) {
    if (textDraft || busy) return;
    if (event.button === 0 && props.mode === "capture") {
      const stamp = { time: event.timeStamp, x: event.clientX, y: event.clientY };
      const repeated = event.detail >= 2 || isDoubleClick(lastPointerDown.current, stamp, CAPTURE_DOUBLE_CLICK_MS, CAPTURE_DOUBLE_CLICK_DIST);
      lastPointerDown.current = stamp;
      const target = event.target;
      const onControl = target instanceof Element && Boolean(target.closest("textarea, input, button, select, .toolbar, .subbar, .record-panel"));
      if (repeated && !onControl) {
        drag.current = null;
        const framed = framedSelection.current;
        const selection = framed.w >= 4 && framed.h >= 4 ? framed : props.selection;
        void run("copy", selection);
        return;
      }
    }
    const point = toImage(event);
    if (cropping) {
      const start = { x: Math.round(point.x), y: Math.round(point.y) };
      drag.current = { kind: "crop", start, last: point, origin: null, box: null };
      setCrop(normalize(start.x, start.y, start.x, start.y));
      return;
    }
    const handle = selected ? handleAt(point) : null;
    if (handle && selected) {
      const layer = layers.find((item) => item.id === selected) ?? null;
      drag.current = { kind: "resize", id: selected, handle, start: point, last: point, origin: layer, box: layer ? layerBounds(layer) : null };
      capturePointer(event);
      return;
    }
    if (tool === "select") {
      const hitLayer = layerAt(point);
      choose(hitLayer?.id ?? null, hitLayer?.type === "text" ? hitLayer.size : undefined);
      if (hitLayer && "color" in hitLayer && hitLayer.color) {
        if (hitLayer.type === "highlight") {
          highlightColorRef.current = hitLayer.color;
          setHighlightColor(hitLayer.color);
        } else {
          colorRef.current = hitLayer.color;
          setColor(hitLayer.color);
        }
      }
      if (hitLayer && "thickness" in hitLayer) {
        thicknessRef.current = hitLayer.thickness;
        setThickness(hitLayer.thickness);
      }
      if (hitLayer && (hitLayer.type === "rect" || hitLayer.type === "ellipse")) {
        setFilled(hitLayer.filled);
      }
      if (hitLayer?.type === "text") {
        const bg = hitLayer.bg ?? "none";
        textBgRef.current = bg;
        setTextBg(bg);
      }
      if (hitLayer?.type === "mosaic") {
        blockRef.current = hitLayer.block;
        setBlock(hitLayer.block);
        setMosaicMode(hitLayer.mode ?? "pixelate");
        setMosaicShape(hitLayer.shape ?? "rect");
      }
      if (hitLayer) {
        drag.current = { kind: "move", id: hitLayer.id, start: point, last: point, origin: hitLayer, box: null };
        capturePointer(event);
        return;
      }
      const edge = props.editableSelection ? selectionHandleAt(point) : null;
      if (edge && props.onSelectionChange) {
        drag.current = { kind: "resize-selection", handle: edge, start: point, last: point, origin: null, box: props.selection };
        return;
      }
      if (props.editableSelection && props.onSelectionChange && !contains(props.selection, point.x, point.y)) {
        drag.current = { kind: "new-selection", start: point, last: point, origin: null, box: props.selection };
        return;
      }
      if (props.editableSelection && contains(props.selection, point.x, point.y)) {
        drag.current = { kind: "move-selection", start: point, last: point, origin: null, box: props.selection };
      }
      return;
    }
    if (!contains(props.selection, point.x, point.y)) return;
    if (tool === "text") {
      const hitLayer = layerAt(point);
      if (hitLayer?.type === "text") {
        choose(hitLayer.id, hitLayer.size);
        drag.current = { kind: "move", id: hitLayer.id, start: point, last: point, origin: hitLayer, box: null };
        capturePointer(event);
        return;
      }
      choose(null);
      if (!textDraft) {
        event.preventDefault();
        const next = { x: point.x, y: point.y, value: "" };
        caretRef.current = { start: 0, end: 0 };
        textDraftRef.current = next;
        setTextDraft(next);
      }
      return;
    }
    if (tool === "number") {
      push(renumberBadges([...layers, { id: uid(), type: "number", x: point.x, y: point.y, n: 0, color }]));
      return;
    }
    if (tool === "watermark") {
      const without = layers.filter((layer) => layer.type !== "watermark");
      push([...without, { id: uid(), type: "watermark", text: watermark || "FloatShot", color, size: fontSize }]);
      return;
    }
    const id = uid();
    const activeColor = tool === "highlight" ? highlightColor : color;
    const created = createDraft(id, tool, point, activeColor, thickness, filled, block, radius, ellipseHighlight, mosaicMode, mosaicShape);
    if (created) {
      commitDraft(created);
      drag.current = { kind: "draw", id, start: point, last: point, origin: created, box: null };
      capturePointer(event);
    }
  }

  function applyMove(event: MoveSnapshot) {
    const current = drag.current;
    if (!current || (event.buttons & 1) === 0) {
      if (!current && props.editableSelection && stageRef.current) {
        stageRef.current.style.cursor = resizeCursor(selectionHandleAt(toImage(event)));
      }
      return;
    }
    const raw = toImage(event);
    if (isDragGlitch(raw, current.last, { w: props.image.naturalWidth, h: props.image.naturalHeight })) return;
    current.last = raw;
    const point = raw;
    if (current.kind === "crop") {
      const bounds = { x: 0, y: 0, w: props.image.naturalWidth, h: props.image.naturalHeight };
      const sx = Math.round(current.start.x);
      const sy = Math.round(current.start.y);
      const px = Math.round(point.x);
      const py = Math.round(point.y);
      const next = snapRect(event.shiftKey ? square(sx, sy, px, py) : normalize(sx, sy, px, py), bounds);
      setCrop(next);
      return;
    }
    if (current.kind === "draw" && current.origin) {
      if (current.origin.type === "brush" || (current.origin.type === "mosaic" && current.origin.shape !== "rect")) {
        const next = appendStrokePoint(current.origin, point);
        if (next !== current.origin) {
          current.origin = next;
          commitDraft(next);
        }
        return;
      }
      commitDraft(updateDraft(current.origin, current.start, point, event.shiftKey));
      return;
    }
    if (current.kind === "move" && current.origin) {
      const dx = point.x - current.start.x;
      const dy = point.y - current.start.y;
      const moved = moveLayer(current.origin, dx, dy);
      setLayers((items) => {
        const updated = items.map((item) => item.id === current.origin?.id ? moved : item);
        layersRef.current = updated;
        return updated;
      });
      return;
    }
    if (current.kind === "resize" && current.box && current.handle && current.origin) {
      if (stageRef.current) stageRef.current.style.cursor = resizeCursor(current.handle);
      const box = resizeBox(current.box, current.handle, point.x, point.y);
      const next = applyBox(current.origin, box, current.handle, point, event.shiftKey);
      if (next.type === "text") {
        fontSizeRef.current = next.size;
        setFontSize(next.size);
      }
      setLayers((items) => {
        const updated = items.map((item) => item.id === current.origin?.id ? next : item);
        layersRef.current = updated;
        return updated;
      });
      return;
    }
    if (current.kind === "resize-selection" && current.box && current.handle && props.onSelectionChange) {
      if (stageRef.current) stageRef.current.style.cursor = resizeCursor(current.handle);
      const next = snapRect(
        resizeBox(current.box, current.handle, Math.round(point.x), Math.round(point.y)),
        { x: 0, y: 0, w: props.image.naturalWidth, h: props.image.naturalHeight },
      );
      props.onSelectionChange(next);
      return;
    }
    if (current.kind === "new-selection" && props.onSelectionChange) {
      if (Math.hypot(point.x - current.start.x, point.y - current.start.y) * scale() < NEW_SELECTION_SLOP) return;
      const sx = Math.round(current.start.x);
      const sy = Math.round(current.start.y);
      const px = Math.round(point.x);
      const py = Math.round(point.y);
      const next = snapRect(
        event.shiftKey ? square(sx, sy, px, py) : normalize(sx, sy, px, py),
        { x: 0, y: 0, w: props.image.naturalWidth, h: props.image.naturalHeight },
      );
      props.onSelectionChange(next);
      return;
    }
    if (current.kind === "move-selection" && current.box && props.onSelectionChange) {
      const dx = Math.round(point.x - current.start.x);
      const dy = Math.round(point.y - current.start.y);
      const next = snapRect(
        { ...current.box, x: current.box.x + dx, y: current.box.y + dy },
        { x: 0, y: 0, w: props.image.naturalWidth, h: props.image.naturalHeight },
      );
      props.onSelectionChange(next);
    }
  }

  function flushMove() {
    if (moveRaf.current) {
      cancelAnimationFrame(moveRaf.current);
      moveRaf.current = 0;
    }
    const snapshot = pendingMove.current;
    pendingMove.current = null;
    if (snapshot) applyMove(snapshot);
  }

  // High-frequency pointers fire far more often than the display refreshes.
  // Coalesce to one update per frame: keep only the newest snapshot and let the
  // layout effect render once, instead of a full re-render per event.
  function onPointerMove(event: React.PointerEvent) {
    pendingMove.current = { clientX: event.clientX, clientY: event.clientY, buttons: event.buttons, shiftKey: event.shiftKey };
    if (moveRaf.current) return;
    moveRaf.current = requestAnimationFrame(() => {
      moveRaf.current = 0;
      const snapshot = pendingMove.current;
      pendingMove.current = null;
      if (snapshot) applyMove(snapshot);
    });
  }

  useEffect(() => () => {
    if (moveRaf.current) cancelAnimationFrame(moveRaf.current);
  }, []);

  function onPointerUp(event: React.PointerEvent) {
    flushMove();
    const current = drag.current;
    drag.current = null;
    if (stageRef.current) stageRef.current.style.cursor = "";
    if (current?.kind === "new-selection" && current.box && props.onSelectionChange && (props.selection.w < 4 || props.selection.h < 4)) {
      props.onSelectionChange(current.box);
    }
    if (current?.kind === "draw") {
      let finished = draftRef.current;
      if (current.origin && (current.origin.type === "brush" || (current.origin.type === "mosaic" && current.origin.shape !== "rect"))) {
        const point = toImage(event);
        finished = isDragGlitch(point, current.last, { w: props.image.naturalWidth, h: props.image.naturalHeight })
          ? current.origin
          : appendStrokePoint(current.origin, point);
      }
      if (finished) {
        const box = layerBounds(finished);
        if (box.w > 2 || box.h > 2 || finished.type === "brush" || (finished.type === "mosaic" && finished.shape !== "rect")) {
          push([...layers, finished]);
          choose(finished.id);
          if (finished.type === "highlight") {
            highlightColorRef.current = finished.color ?? highlightColorRef.current;
            setHighlightColor(finished.color ?? highlightColorRef.current);
            setEllipseHighlight(finished.ellipse);
          }
        }
        commitDraft(null);
      }
    }
    if (current?.kind === "move" && current.origin?.type === "text") {
      const distance = Math.hypot(current.last.x - current.start.x, current.last.y - current.start.y);
      if (distance < 4) {
        const origin = current.origin;
        setLayers((items) => {
          const updated = items.map((item) => item.id === origin.id ? origin : item);
          layersRef.current = updated;
          return updated;
        });
        editText(origin);
        return;
      }
    }
    if (current?.kind === "move" || current?.kind === "resize") {
      setUndo((stack) => [...stack.slice(-40), undoSnapshot(current.origin, layersRef.current)]);
      setRedo([]);
    }
  }

  function undoSnapshot(origin: Layer | null, current: Layer[]): Layer[] {
    if (!origin) return current;
    return current.map((item) => item.id === origin.id ? origin : item);
  }

  function layerAt(point: { x: number; y: number }): Layer | null {
    const hit = hitTest(layers, point.x, point.y);
    return layers.find((item) => item.id === hit) ?? null;
  }

  function handleAt(point: { x: number; y: number }): string | null {
    const layer = layers.find((item) => item.id === selected);
    if (!layer || layer.type === "watermark" || layer.type === "brush" || (layer.type === "mosaic" && layer.shape !== "rect")) return null;
    const pad = 8 / scale();
    if (layer.type === "arrow") {
      if (Math.hypot(point.x - layer.x1, point.y - layer.y1) < pad * 1.4) return "start";
      if (Math.hypot(point.x - layer.x2, point.y - layer.y2) < pad * 1.4) return "end";
      return null;
    }
    const box = layerBounds(layer);
    if (layer.type === "text") {
      const corners: Array<[string, number, number]> = [
        ["nw", box.x, box.y], ["ne", box.x + box.w, box.y], ["sw", box.x, box.y + box.h], ["se", box.x + box.w, box.y + box.h],
      ];
      return corners.find(([, x, y]) => Math.abs(point.x - x) <= pad && Math.abs(point.y - y) <= pad)?.[0] ?? null;
    }
    return spotAt(point, box, pad);
  }

  function selectionHandleAt(point: { x: number; y: number }): string | null {
    return spotAt(point, props.selection, 10 / scale());
  }

  function spotAt(point: { x: number; y: number }, box: Rect, pad: number): string | null {
    const spots: Array<[string, number, number]> = [
      ["nw", box.x, box.y], ["ne", box.x + box.w, box.y], ["sw", box.x, box.y + box.h], ["se", box.x + box.w, box.y + box.h],
      ["n", box.x + box.w / 2, box.y], ["s", box.x + box.w / 2, box.y + box.h], ["w", box.x, box.y + box.h / 2], ["e", box.x + box.w, box.y + box.h / 2],
    ];
    return spots.find(([, x, y]) => Math.abs(point.x - x) <= pad && Math.abs(point.y - y) <= pad)?.[0] ?? null;
  }

  function editText(layer: Extract<Layer, { type: "text" }>) {
    colorRef.current = layer.color;
    setColor(layer.color);
    fontSizeRef.current = layer.size;
    setFontSize(layer.size);
    textBgRef.current = layer.bg ?? "none";
    setTextBg(layer.bg ?? "none");
    caretRef.current = { start: layer.text.length, end: layer.text.length };
    const next = { id: layer.id, x: layer.x, y: layer.y, value: layer.text };
    textDraftRef.current = next;
    setTextDraft(next);
    choose(layer.id, layer.size);
  }

  function commitText() {
    const current = textDraftRef.current;
    if (!current) return;
    textDraftRef.current = null;
    setTextDraft(null);
    const value = current.value;
    const size = fontSizeRef.current;
    const ink = colorRef.current;
    const bg = textBgRef.current;
    if (!value.trim()) {
      if (current.id) {
        push(layersRef.current.filter((layer) => layer.id !== current.id));
        choose(null);
      }
      return;
    }
    if (current.id) {
      const previous = layersRef.current.find((layer) => layer.id === current.id);
      if (previous?.type === "text" && previous.text === value && previous.color === ink && previous.size === size && (previous.bg ?? "none") === bg && previous.x === current.x && previous.y === current.y) return;
      push(layersRef.current.map((layer) => layer.id === current.id && layer.type === "text" ? { ...layer, text: value, color: ink, size, bg } : layer));
      choose(current.id, size);
      return;
    }
    const layer: Layer = { id: uid(), type: "text", x: current.x, y: current.y, text: value, color: ink, size, bg };
    push([...layersRef.current, layer]);
    choose(layer.id, layer.size);
  }

  function blurText(event: React.FocusEvent<HTMLTextAreaElement>) {
    rememberCaret(event.currentTarget);
    if (keepTextFocus.current) return;
    const next = event.relatedTarget;
    if (next instanceof Element && next.closest(".subbar")) return;
    commitText();
  }

  function placeTranslation(lines: LineBox[], texts: string[], note: string) {
    const patches = replacementLayers(
      lines,
      texts,
      props.selection.x,
      props.selection.y,
      props.image.pixels ?? null,
      props.image.naturalWidth,
      props.image.naturalHeight,
    );
    if (patches.length === 0) {
      setOcrText(plainTranslation(texts));
      setNote(t("translateLoose"));
      return;
    }
    push([...layersRef.current, ...patches]);
    setOcrText("");
    void navigator.clipboard.writeText(plainTranslation(texts)).catch(() => undefined);
    setNote(note);
  }

  async function translateSelection() {
    if (busy) return;
      setBusy(true);
    setNote(t("recognizing"));
    try {
      const rendered = await renderPng(props.image, props.selection, layers, true);
      const found = await ocrLines(rendered.bytes);
      const english = found
        .filter((line) => /[A-Za-z]/.test(line.text) && line.w >= 2 && line.h >= 2)
        .sort((left, right) => left.y - right.y || left.x - right.x);
      if (english.length === 0) {
        setOcrText("");
        setNote(t("ocrEmpty"));
        return;
      }
      setNote(t("translating"));
      const batches: LineBox[][] = [];
      for (let index = 0; index < english.length; index += 8) batches.push(english.slice(index, index + 8));
      let painted = 0;
      const copied: string[] = [];
      await runInOrder(
        batches,
        async (batch) => {
          const numbered = batch.map((line, index) => `${index + 1}. ${line.text.replace(/\s+/g, " ").trim()}`).join("\n");
          const raw = await translateEnglishToChinese(numbered);
          const chinese = parseNumberedTranslation(raw, batch.length);
          return chinese && hasChinese(chinese) ? chinese : null;
        },
        (chinese, batch) => {
          if (!chinese) return;
          placeTranslation(batch, chinese, t("translating"));
          painted += 1;
          copied.push(...chinese);
        },
      );
      if (painted === 0) {
        setNote(t("translateEnglish"));
        return;
      }
      void navigator.clipboard.writeText(plainTranslation(copied)).catch(() => undefined);
      setNote(t("translated"));
    } catch (error) {
      setNote(error instanceof Error ? error.message : String(error));
    } finally {
      setBusy(false);
    }
  }

  async function run(action: Action, selection = props.selection) {
    setBusy(true);
    setNote(action === "ocr" ? (ocrEngine === "ai" ? t("seeing") : t("recognizing")) : "");
    try {
      commitText();
      const marks = layersRef.current;
      const activeBeautify = beautifyRef.current;
      if (action === "copy" && marks.length === 0 && !activeBeautify.enabled && props.onPlainCopy) {
        const handled = await props.onPlainCopy(selection);
        if (handled) return;
      }
      if (action === "pin" && marks.length === 0 && !activeBeautify.enabled && props.onPlainPin) {
        const handled = await props.onPlainPin(selection);
        if (handled) return;
      }
      if (action === "pin" && (marks.length > 0 || activeBeautify.enabled) && props.onAnnotatedPin) {
        try {
          tracePage("pin: render begin");
          const frame = renderRgba(props.image, selection, marks, activeBeautify);
          tracePage("pin: render done");
          const handled = await props.onAnnotatedPin(frame.pixels, frame.width, frame.height, selection, marks);
          if (handled) return;
        } catch {
          // Binary bodies are not available everywhere. The base64 path below still pins.
        }
      }
      const plain = marks.length === 0 && !activeBeautify.enabled;
      const needsBase = action !== "pin" && !plain;
      const baseTask = needsBase ? renderPng(props.image, selection, [], false) : null;
      if (action === "pin") tracePage("pin: render begin");
      const rendered = await renderPng(props.image, selection, marks, true, activeBeautify);
      if (action === "pin") tracePage("pin: render done");
      // `pin` keeps an empty Base64 base for the legacy path, but the binary
      // frame still needs a real comparison image, so it uses the shot itself.
      // Otherwise reuse the same render when plain, or the un-annotated one.
      const baseResult = action === "pin"
        ? { base64: "", bytes: rendered.bytes }
        : (baseTask ? await baseTask : rendered);
      const recognized = action === "ocr" ? await ocrPng(rendered.bytes, ocrEngine) : "";
      const text = await props.onAction(action, rendered.base64, baseResult.base64, marks, rendered.bytes, baseResult.bytes, recognized);
      if (action === "ocr") {
        const value = typeof text === "string" ? text.trim() : "";
        setOcrText(value);
        if (!value) setNote(t("ocrEmpty"));
        else {
          try {
            await navigator.clipboard.writeText(value);
          } catch {
            // The desktop command already placed the text on the clipboard when it could.
          }
          setNote(t("ocrCopied"));
        }
      } else if (typeof text === "string") {
        setOcrText(text);
      }
    } catch (error) {
      setNote(error instanceof Error ? error.message : String(error));
    } finally {
      setBusy(false);
    }
  }

  function armWheelUndo() {
    if (!wheelArmed.current) {
      wheelArmed.current = true;
      const snapshot = layersRef.current;
      setUndo((stack) => [...stack.slice(-(MAX_UNDO - 1)), snapshot]);
      setRedo([]);
    }
    window.clearTimeout(wheelTimer.current);
    wheelTimer.current = window.setTimeout(() => {
      wheelArmed.current = false;
    }, 450);
  }

  function cancelGesture() {
    const current = drag.current;
    drag.current = null;
    pendingMove.current = null;
    commitDraft(null);
    if (stageRef.current) stageRef.current.style.cursor = "";
    if (!current) return;
    if ((current.kind === "move" || current.kind === "resize") && current.origin) {
      const origin = current.origin;
      setLayers((items) => {
        const updated = items.map((item) => item.id === origin.id ? origin : item);
        layersRef.current = updated;
        return updated;
      });
    }
    if ((current.kind === "move-selection" || current.kind === "resize-selection") && current.box && props.onSelectionChange) {
      props.onSelectionChange(current.box);
    }
    if (current.kind === "crop") setCrop(null);
  }

  tuneRef.current = (direction: number) => {
    const selectedLayer = layersRef.current.find((item) => item.id === selectedRef.current) ?? null;
    const kind = selectedLayer?.type ?? toolRef.current;
    if (kind === "text" || kind === "watermark") {
      const next = Math.min(MAX_FONT, Math.max(MIN_FONT, fontSizeRef.current + direction * 2));
      if (next === fontSizeRef.current) return;
      const affects = layersRef.current.some((item) => (
        (kind === "watermark" && item.type === "watermark")
        || (kind === "text" && item.type === "text" && item.id === selectedRef.current)
      ));
      if (affects) armWheelUndo();
      changeFontSize(next);
      return;
    }
    if (kind === "mosaic") {
      const next = Math.min(32, Math.max(4, blockRef.current + direction * 2));
      if (next === blockRef.current) return;
      blockRef.current = next;
      setBlock(next);
      if (selectedLayer?.type !== "mosaic" || selectedLayer.block === next) return;
      armWheelUndo();
      const updated = layersRef.current.map((item) => item.id === selectedLayer.id && item.type === "mosaic" ? { ...item, block: next } : item);
      layersRef.current = updated;
      setLayers(updated);
      return;
    }
    if (kind === "rect" || kind === "ellipse" || kind === "arrow" || kind === "brush") {
      const next = Math.min(16, Math.max(2, thicknessRef.current + direction));
      if (next === thicknessRef.current) return;
      thicknessRef.current = next;
      setThickness(next);
      if (!selectedLayer || !("thickness" in selectedLayer) || selectedLayer.thickness === next) return;
      armWheelUndo();
      const updated = layersRef.current.map((item) => item.id === selectedLayer.id && "thickness" in item ? { ...item, thickness: next } : item);
      layersRef.current = updated;
      setLayers(updated);
    }
  };

  const onKeyRef = useRef<(event: KeyboardEvent) => void>(() => {});
  onKeyRef.current = (event: KeyboardEvent) => {
    const target = event.target as HTMLElement | null;
    if (target && (target.tagName === "TEXTAREA" || target.tagName === "INPUT")) return;
    if (event.key === "Escape") {
      if (drag.current) {
        event.preventDefault();
        event.stopPropagation();
        cancelGesture();
        return;
      }
      if (selectedRef.current) {
        event.preventDefault();
        event.stopPropagation();
        choose(null);
        return;
      }
      props.onClose();
      return;
    }
    if (event.key === "Enter") {
      event.preventDefault();
      void run("copy");
      return;
    }
    if (event.key === "Tab") {
      event.preventDefault();
      const nextId = cycleSelectedLayer(layersRef.current, selectedRef.current, event.shiftKey);
      if (nextId) {
        setTool("select");
        const targetLayer = layersRef.current.find((item) => item.id === nextId);
        choose(nextId, targetLayer?.type === "text" ? targetLayer.size : undefined);
      }
      return;
    }
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "d") {
      event.preventDefault();
      const targetLayer = layersRef.current.find((item) => item.id === selectedRef.current);
      if (targetLayer && targetLayer.type !== "watermark") {
        const copy = duplicateLayer(targetLayer);
        push(renumberBadges([...layersRef.current, copy]));
        const created = layersRef.current.find((item) => item.id === copy.id) ?? copy;
        choose(created.id, created.type === "text" ? created.size : undefined);
      }
      return;
    }
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "c") {
      event.preventDefault();
      void run("copy");
      return;
    }
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "p") {
      event.preventDefault();
      void run("pin");
      return;
    }
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "z") {
      event.preventDefault();
      if (event.shiftKey) {
        setRedo((stack) => {
          const previous = stack[stack.length - 1];
          if (!previous) return stack;
          setUndo((items) => [...items, layersRef.current]);
          restoreLayers(previous);
          return stack.slice(0, -1);
        });
      } else {
        setUndo((stack) => {
          const previous = stack[stack.length - 1];
          if (!previous) return stack;
          setRedo((items) => [...items, layersRef.current]);
          restoreLayers(previous);
          return stack.slice(0, -1);
        });
      }
      return;
    }
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "s") {
      event.preventDefault();
      void run("save");
      return;
    }
    if (event.key === "Delete" || event.key === "Backspace") {
      if (selectedRef.current) {
        push(renumberBadges(layersRef.current.filter((layer) => layer.id !== selectedRef.current)));
      }
      choose(null);
      return;
    }
    const arrowStep = event.key === "ArrowLeft" || event.key === "ArrowRight" || event.key === "ArrowUp" || event.key === "ArrowDown";
    if (arrowStep && !event.ctrlKey && !event.metaKey) {
      event.preventDefault();
      const step = event.shiftKey ? 10 : 1;
      const dx = event.key === "ArrowLeft" ? -step : event.key === "ArrowRight" ? step : 0;
      const dy = event.key === "ArrowUp" ? -step : event.key === "ArrowDown" ? step : 0;
      const id = selectedRef.current;
      const layer = layersRef.current.find((item) => item.id === id);
      if (layer && layer.type !== "watermark" && !event.altKey) {
        if (!event.repeat) {
          setUndo((stack) => [...stack.slice(-(MAX_UNDO - 1)), layersRef.current]);
          setRedo([]);
        }
        const next = layersRef.current.map((item) => item.id === id ? moveLayer(item, dx, dy) : item);
        layersRef.current = next;
        setLayers(next);
        return;
      }
      if (props.editableSelection && props.onSelectionChange) {
        const bounds = { x: 0, y: 0, w: props.image.naturalWidth, h: props.image.naturalHeight };
        if (event.altKey) {
          props.onSelectionChange(snapRect(nudgeRectSize(props.selection, dx, dy, bounds), bounds));
        } else {
          props.onSelectionChange(snapRect({ ...props.selection, x: props.selection.x + dx, y: props.selection.y + dy }, bounds));
        }
      }
      return;
    }
    if (!event.ctrlKey && !event.metaKey && !event.altKey) {
      if (event.key.toLowerCase() === "b") {
        event.preventDefault();
        setBeautify((prev) => ({ ...prev, enabled: !prev.enabled }));
        setBeautifyOpen((prev) => !beautifyRef.current.enabled || !prev ? !beautifyRef.current.enabled : false);
        return;
      }
      const picked = event.key >= "1" && event.key <= "9" ? TOOLS[Number(event.key) - 1] : TOOL_KEY[event.key.toLowerCase()];
      if (picked) {
        event.preventDefault();
        setTool(picked);
      }
    }
  };
  useEffect(() => {
    const handler = (event: KeyboardEvent) => onKeyRef.current(event);
    window.addEventListener("keydown", handler, true);
    return () => window.removeEventListener("keydown", handler, true);
  }, []);
  useEffect(() => {
    const node = stageRef.current;
    if (!node) return;
    const onWheel = (event: WheelEvent) => {
      if (textDraftRef.current) return;
      const hit = event.target;
      if (hit instanceof Element && hit.closest("textarea, input, select, .toolbar, .subbar")) return;
      event.preventDefault();
      tuneRef.current(event.deltaY > 0 ? -1 : 1);
    };
    node.addEventListener("wheel", onWheel, { passive: false });
    return () => node.removeEventListener("wheel", onWheel);
  }, []);

  const stageStyle = props.desktop
    ? { position: "absolute" as const, inset: 0, width: "100%", height: "100%" }
    : { width: props.image.naturalWidth, height: props.image.naturalHeight, maxWidth: "100%", maxHeight: "calc(100vh - 120px)" };
  const box = selectionCss(props.selection, props.image, frame, Boolean(props.desktop));
  const selScale = box.width / Math.max(props.selection.w, 1);
  const selectedLayer = layers.find((item) => item.id === selected) ?? null;
  const textSelected = selectedLayer?.type === "text";
  const shapeSelected = selectedLayer?.type === "rect" || selectedLayer?.type === "ellipse" || selectedLayer?.type === "arrow" || selectedLayer?.type === "brush";
  const mosaicSelected = selectedLayer?.type === "mosaic";
  const highlightSelected = selectedLayer?.type === "highlight";
  const colorTarget = tool === "highlight" || highlightSelected
    ? (selectedLayer?.type === "highlight" ? selectedLayer.color ?? highlightColor : highlightColor)
    : color;
  const supportsColor = (tool !== "select" && tool !== "number" && tool !== "spotlight" && !(tool === "mosaic" && mosaicMode !== "solid"))
    || (selectedLayer != null && selectedLayer.type !== "spotlight" && !(selectedLayer.type === "mosaic" && selectedLayer.mode !== "solid"))
    || Boolean(textDraft);
  const tuningShape = tool === "rect" || tool === "ellipse" || tool === "arrow" || tool === "brush" || (tool === "select" && shapeSelected);
  const tuningMosaic = tool === "mosaic" || (tool === "select" && mosaicSelected);
  const showSubbar = beautifyOpen || supportsColor || tuningShape || tuningMosaic || highlightSelected || textSelected;
  const selectedScreen = selectedLayer
    ? (selectedLayer.type === "arrow" ? null : layerScreenBox(layerBounds(selectedLayer), props.selection, box))
    : null;
  const arrowPoints = selectedLayer?.type === "arrow"
    ? {
        x1: box.left + (selectedLayer.x1 - props.selection.x) * selScale,
        y1: box.top + (selectedLayer.y1 - props.selection.y) * selScale,
        x2: box.left + (selectedLayer.x2 - props.selection.x) * selScale,
        y2: box.top + (selectedLayer.y2 - props.selection.y) * selScale,
      }
    : null;
  const dockStyle = props.desktop && dock ? { left: dock.left, top: dock.top, width: dock.width, maxWidth: dock.width, bottom: "auto", right: "auto", transform: "none", boxSizing: "border-box" as const } : undefined;
  const headerScaled = beautify.enabled && beautify.showHeader ? BEAUTIFY_HEADER_HEIGHT * selScale : 0;
  const padScaled = beautify.enabled ? beautify.padding * selScale : 0;
  const cornerScaled = beautify.enabled ? Math.min(beautify.cornerRadius * selScale, Math.min(box.width, box.height + headerScaled) * 0.5) : 0;
  const contentRadius = beautify.enabled ? (beautify.showHeader ? `0 0 ${cornerScaled}px ${cornerScaled}px` : cornerScaled) : 0;

  return (
    <div className={props.desktop ? "anno-layer" : "editor-root"}>
      <div
        className="stage"
        ref={stageRef}
        style={stageStyle}
        onContextMenu={(event) => {
          event.preventDefault();
          if (props.mode !== "capture") return;
          if (textDraftRef.current) {
            commitText();
            return;
          }
          if (selectedRef.current) {
            choose(null);
            return;
          }
          if (toolRef.current !== "select") {
            setTool("select");
            return;
          }
          props.onResetSelection?.();
        }}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
      >
        {!props.desktop && <img src={props.image.src} alt="" draggable={false} />}
        <Shade box={box} />
        {beautify.enabled && (
          <div
            className="beautify-backdrop"
            style={{
              left: box.left - padScaled,
              top: box.top - headerScaled - padScaled,
              width: box.width + padScaled * 2,
              height: box.height + headerScaled + padScaled * 2,
              background: padScaled > 0 ? beautifyBackgroundCss(beautify.background) : "transparent",
            }}
          >
            <div
              className={beautify.shadow && padScaled > 0 ? "beautify-card shadow" : "beautify-card"}
              style={{
                left: padScaled,
                top: padScaled,
                width: box.width,
                height: box.height + headerScaled,
                borderRadius: cornerScaled,
              }}
            >
              {headerScaled > 0 && (
                <div className={beautify.darkHeader ? "beautify-header dark" : "beautify-header"} style={{ height: headerScaled }}>
                  <i style={{ background: "#ff5f57" }} />
                  <i style={{ background: "#febc2e" }} />
                  <i style={{ background: "#28c840" }} />
                </div>
              )}
            </div>
          </div>
        )}
        <canvas ref={canvasRef} className="anno" hidden={!paintCanvas} style={{ left: box.left, top: box.top, width: box.width, height: box.height, borderRadius: contentRadius }} />
        <div className="hole" style={{ left: box.left, top: box.top, width: box.width, height: box.height, borderRadius: contentRadius }} />
        {props.editableSelection && <SelectionHandles box={box} />}
        {selected && !textDraft && <Handles layer={selectedLayer} box={selectedScreen ?? box} arrowPoints={arrowPoints} />}
        {selectedScreen && !textDraft && <div className="layer-box" style={selectedScreen} />}
        {crop && <div className="crop" style={selectionCss(crop, props.image, frame, Boolean(props.desktop))} />}
        {textDraft && (
          <textarea
            key={textDraft.id ?? `${textDraft.x}:${textDraft.y}`}
            ref={textAreaRef}
            autoFocus
            className={`text-draft bg-${textBg}`}
            style={{
              left: box.left + (textDraft.x - props.selection.x) * selScale,
              top: box.top + (textDraft.y - props.selection.y) * selScale,
              color: textBg === "solid" ? (color === "#ffffff" || color === "#facc15" ? "#111111" : "#ffffff") : color,
              background: textBg === "solid" ? color : textBg === "frosted" ? "rgba(22, 22, 26, 0.8)" : "transparent",
              fontSize: fontSize * selScale,
            }}
            value={textDraft.value}
            onChange={(event) => {
              const next = { ...textDraft, value: event.target.value };
              textDraftRef.current = next;
              setTextDraft(next);
              rememberCaret(event.currentTarget);
            }}
            onSelect={(event) => rememberCaret(event.currentTarget)}
            onKeyUp={(event) => rememberCaret(event.currentTarget)}
            onMouseUp={(event) => rememberCaret(event.currentTarget)}
            onFocus={(event) => {
              const caret = caretRef.current;
              event.currentTarget.setSelectionRange(caret.start, caret.end);
            }}
            onKeyDown={(event) => {
              if (event.key === "Enter" && !event.shiftKey) {
                event.preventDefault();
                event.stopPropagation();
                commitText();
              }
              if (event.key === "Escape") {
                event.stopPropagation();
                textDraftRef.current = null;
                setTextDraft(null);
              }
            }}
            onBlur={blurText}
          />
        )}
        <div className="size-label" style={{ left: box.left, top: Math.max(8, box.top - 28) }}>{Math.round(props.selection.w)} × {Math.round(props.selection.h)}</div>
      </div>
      <div className="toolbar" ref={barRef} style={dockStyle}>
        {TOOLS.map((item) => (
          <button key={item} className={tool === item ? "on" : ""} title={`${t(item)} (${TOOL_LABEL[item]})`} onClick={() => {
            setTool(item);
            if (item !== "watermark") return;
            const mark = layers.find((layer) => layer.type === "watermark");
            if (mark?.type !== "watermark") return;
            fontSizeRef.current = mark.size;
            setFontSize(mark.size);
          }}><ToolIcon name={item} /></button>
        ))}
        <button
          className={beautify.enabled ? "on" : ""}
          title={`${t("beautify")} (B)`}
          onClick={() => {
            const nextEnabled = !beautify.enabled;
            setBeautify((prev) => ({ ...prev, enabled: nextEnabled }));
            setBeautifyOpen(nextEnabled);
          }}
        >
          <ToolIcon name="beautify" />
        </button>
        <span className="split" />
        <button title={t("undo")} onClick={() => {
          const previous = undo[undo.length - 1];
          if (!previous) return;
          setRedo((stack) => [...stack, layers]);
          setUndo((stack) => stack.slice(0, -1));
          restoreLayers(previous);
        }}><ToolIcon name="undo" /></button>
        <button title={t("redo")} onClick={() => {
          const previous = redo[redo.length - 1];
          if (!previous) return;
          setUndo((stack) => [...stack, layers]);
          setRedo((stack) => stack.slice(0, -1));
          restoreLayers(previous);
        }}><ToolIcon name="redo" /></button>
        <span className="split" />
        {props.mode === "capture" && props.onScroll && <button title={t("scroll")} onClick={props.onScroll}><ToolIcon name="scroll" /></button>}
        {props.mode === "capture" && props.onRecord && (
          <button title={t("record")} onClick={() => props.onRecord?.()}><ToolIcon name="record" /></button>
        )}
        {props.mode === "editor" && props.onRotate && <button title={t("rotate")} onClick={() => props.onRotate?.(layers)}><ToolIcon name="rotate" /></button>}
        {props.mode === "editor" && props.onCrop && (
          <button title={t("crop")} className={cropping ? "on wide" : "wide"} onClick={() => { setCropping((value) => !value); setCrop(null); }}>{t("crop")}</button>
        )}
        {cropping && crop && props.onCrop && <button className="wide" onClick={() => props.onCrop?.(crop)}>{t("apply")}</button>}
        <select className="ocr-engine" title={t("ocr")} value={ocrEngine} onChange={(event) => setOcrEngine(event.target.value as "local" | "ai")}>
          <option value="local">{t("ocrLocal")}</option>
          <option value="ai">{t("ocrAi")}</option>
        </select>
        <button className="wide" title={t("ocr")} onClick={() => void run("ocr")}>OCR</button>
        <button className="wide" title={t("translateHint")} onClick={() => void translateSelection()}>{t("translate")}</button>
        <span className="split" />
        {props.mode === "capture" && props.onLivePin && (
          <button title={t("livePin")} onClick={() => { if (!busy) void props.onLivePin?.(props.selection); }}><ToolIcon name="live-pin" /></button>
        )}
        <button title={t("pin")} onClick={() => void run("pin")}><ToolIcon name="pin" /></button>
        <button title={t("save")} onClick={() => void run("save")}><ToolIcon name="save" /></button>
        <button className="danger" title={t("cancel")} onClick={props.onClose}><ToolIcon name="close" /></button>
        <button className="check" title={t("copy")} onClick={() => void run("copy")}><ToolIcon name="check" /></button>
      </div>
      {showSubbar && (
        <div className="subbar" ref={subRef} onPointerDown={holdTextFocus} onPointerUp={releaseTextFocus} onPointerCancel={releaseTextFocus} style={props.desktop && dock ? { left: dock.left, top: dock.subTop, width: dock.width, maxWidth: dock.width, bottom: "auto", right: "auto", transform: "none", boxSizing: "border-box" } : undefined}>
          {supportsColor && COLORS.map((swatch) => (
            <button key={swatch} className={colorTarget === swatch ? "swatch on" : "swatch"} style={{ background: swatch }} onMouseDown={(event) => event.preventDefault()} onClick={() => changeColor(swatch)} />
          ))}
          {tuningShape && (
            <label>{thickness}<input type="range" min={2} max={16} value={thickness} onPointerDown={rememberSlider} onPointerUp={commitSlider} onLostPointerCapture={commitSlider} onChange={(event) => changeThickness(Number(event.target.value))} /></label>
          )}
          {(tool === "rect" || tool === "ellipse" || selectedLayer?.type === "rect" || selectedLayer?.type === "ellipse") && (
            <label><input type="checkbox" checked={selectedLayer && (selectedLayer.type === "rect" || selectedLayer.type === "ellipse") ? selectedLayer.filled : filled} onChange={(event) => changeFilled(event.target.checked)} />{t("fill")}</label>
          )}
          {(tool === "highlight" || highlightSelected) && (
            <label><input type="checkbox" checked={selectedLayer?.type === "highlight" ? selectedLayer.ellipse : ellipseHighlight} onChange={(event) => setHighlightEllipse(event.target.checked)} />{t("ellipseShape")}</label>
          )}
          {(tool === "text" || tool === "watermark" || textSelected) && (
            <label>{fontSize}<input type="range" min={MIN_FONT} max={MAX_FONT} value={fontSize} onPointerDown={rememberFontSize} onPointerUp={commitFontSize} onLostPointerCapture={commitFontSize} onChange={(event) => changeFontSize(Number(event.target.value))} /></label>
          )}
          {(tool === "text" || textSelected || Boolean(textDraft)) && (
            <div className="seg-group">
              {(["none", "solid", "frosted"] as const).map((style) => (
                <button
                  key={style}
                  className={(selectedLayer?.type === "text" ? (selectedLayer.bg ?? "none") : textBg) === style ? "seg on" : "seg"}
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={() => changeTextBg(style)}
                >
                  {t(style === "none" ? "textPlain" : style === "solid" ? "textBadge" : "textFrosted")}
                </button>
              ))}
            </div>
          )}
          {tool === "watermark" && (
            <input
              value={watermark}
              onFocus={rememberWatermarkText}
              onBlur={commitWatermarkText}
              onChange={(event) => {
                const text = event.target.value;
                setWatermark(text);
                patchWatermarkText(text);
              }}
            />
          )}
          {tuningMosaic && (
            <>
              <div className="seg-group">
                {(["pixelate", "blur", "solid"] as const).map((mode) => (
                  <button
                    key={mode}
                    className={(selectedLayer?.type === "mosaic" ? (selectedLayer.mode ?? "pixelate") : mosaicMode) === mode ? "seg on" : "seg"}
                    onClick={() => changeMosaicMode(mode)}
                  >
                    {t(mode === "pixelate" ? "mosaicPixel" : mode === "blur" ? "mosaicBlur" : "mosaicSolid")}
                  </button>
                ))}
              </div>
              {!mosaicSelected && (
                <div className="seg-group">
                  {(["rect", "brush"] as const).map((shape) => (
                    <button key={shape} className={mosaicShape === shape ? "seg on" : "seg"} onClick={() => setMosaicShape(shape)}>
                      {t(shape === "rect" ? "mosaicRect" : "mosaicBrush")}
                    </button>
                  ))}
                </div>
              )}
              {(selectedLayer?.type === "mosaic" ? (selectedLayer.mode ?? "pixelate") : mosaicMode) !== "solid" && (
                <label>{block}<input type="range" min={4} max={32} value={block} onPointerDown={rememberSlider} onPointerUp={commitSlider} onLostPointerCapture={commitSlider} onChange={(event) => changeBlock(Number(event.target.value))} /></label>
              )}
              {(mosaicSelected ? selectedLayer?.type === "mosaic" && selectedLayer.shape !== "rect" : mosaicShape === "brush") && (
                <label>{radius}<input type="range" min={8} max={48} value={radius} onChange={(event) => setRadius(Number(event.target.value))} /></label>
              )}
            </>
          )}
          {beautifyOpen && (
            <div className="beautify-controls">
              <div className="seg-group">
                {BEAUTIFY_BACKGROUNDS.map((bg) => (
                  <button
                    key={bg.id}
                    className={beautify.background === bg.id ? "swatch on" : "swatch"}
                    title={bg.id}
                    style={{ background: beautifyBackgroundCss(bg.id) }}
                    onClick={() => setBeautify((prev) => ({ ...prev, enabled: true, background: bg.id }))}
                  />
                ))}
              </div>
              <label className="beautify-slider">
                <span>{t("windowPadding")}</span>
                <input
                  type="range"
                  min={BEAUTIFY_PADDING_RANGE.min}
                  max={BEAUTIFY_PADDING_RANGE.max}
                  step={BEAUTIFY_PADDING_RANGE.step}
                  value={beautify.padding}
                  onChange={(event) => setBeautify((prev) => ({ ...prev, enabled: true, padding: Number(event.target.value) }))}
                />
                <span className="val">{beautify.padding}px</span>
              </label>
              <label className="beautify-slider">
                <span>{t("windowRadius")}</span>
                <input
                  type="range"
                  min={BEAUTIFY_RADIUS_RANGE.min}
                  max={BEAUTIFY_RADIUS_RANGE.max}
                  step={BEAUTIFY_RADIUS_RANGE.step}
                  value={beautify.cornerRadius}
                  onChange={(event) => setBeautify((prev) => ({ ...prev, enabled: true, cornerRadius: Number(event.target.value) }))}
                />
                <span className="val">{beautify.cornerRadius}px</span>
              </label>
              <button className={beautify.showHeader ? "seg on" : "seg"} onClick={() => setBeautify((prev) => ({ ...prev, enabled: true, showHeader: !prev.showHeader }))}>
                {t("windowHeader")}
              </button>
              {beautify.showHeader && (
                <button className={beautify.darkHeader ? "seg on" : "seg"} onClick={() => setBeautify((prev) => ({ ...prev, enabled: true, darkHeader: !prev.darkHeader }))}>
                  {t("dark")}
                </button>
              )}
              <button className={beautify.shadow ? "seg on" : "seg"} onClick={() => setBeautify((prev) => ({ ...prev, enabled: true, shadow: !prev.shadow }))}>
                {t("windowShadow")}
              </button>
              <button
                className="seg"
                onClick={() => {
                  const nextJson = JSON.stringify({ ...beautify, enabled: true });
                  void update({ ...settings, defaultBeautify: nextJson }).then(() => setNote(t("saved")));
                }}
              >
                {t("setDefault")}
              </button>
            </div>
          )}
        </div>
      )}
      {(note || ocrText || busy) && (
        <div className="note ocr-result">
          {note ? <b>{note}</b> : <span>{t("busy")}</span>}
          {!busy && ocrText && <span>{ocrText}</span>}
        </div>
      )}
    </div>
  );
}

function selectionCss(selection: Rect, image: ShotImage, frame: { w: number; h: number }, desktop: boolean) {
  const width = frame.w || (desktop ? window.innerWidth : image.naturalWidth);
  const height = frame.h || (desktop ? window.innerHeight : image.naturalHeight);
  const sx = width / Math.max(image.naturalWidth, 1);
  const sy = height / Math.max(image.naturalHeight, 1);
  return { left: selection.x * sx, top: selection.y * sy, width: Math.max(0, selection.w * sx), height: Math.max(0, selection.h * sy) };
}

function sameDock(prev: Dock, next: Dock): boolean {
  return prev.left === next.left && prev.top === next.top && prev.width === next.width && prev.height === next.height && prev.subTop === next.subTop;
}

function fittedBox(node: HTMLElement, maxWidth: number): { w: number; h: number } {
  const previous = {
    width: node.style.width,
    maxWidth: node.style.maxWidth,
    flexWrap: node.style.flexWrap,
    left: node.style.left,
    right: node.style.right,
    top: node.style.top,
    bottom: node.style.bottom,
    transform: node.style.transform,
    boxSizing: node.style.boxSizing,
  };
  node.style.boxSizing = "border-box";
  node.style.left = "0px";
  node.style.right = "auto";
  node.style.top = "0px";
  node.style.bottom = "auto";
  node.style.transform = "none";
  node.style.flexWrap = "nowrap";
  node.style.maxWidth = "none";
  node.style.width = "max-content";
  const unwrapped = Math.ceil(node.offsetWidth);
  const width = Math.min(Math.max(unwrapped, 1), Math.max(1, maxWidth));
  node.style.width = `${width}px`;
  node.style.maxWidth = `${width}px`;
  node.style.flexWrap = unwrapped > maxWidth ? "wrap" : "nowrap";
  const height = Math.ceil(node.offsetHeight);
  node.style.width = previous.width;
  node.style.maxWidth = previous.maxWidth;
  node.style.flexWrap = previous.flexWrap;
  node.style.left = previous.left;
  node.style.right = previous.right;
  node.style.top = previous.top;
  node.style.bottom = previous.bottom;
  node.style.transform = previous.transform;
  node.style.boxSizing = previous.boxSizing;
  return { w: width, h: Math.max(1, height) };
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

function resizeCursor(handle: string | null): string {
  if (handle === "n" || handle === "s") return "ns-resize";
  if (handle === "e" || handle === "w") return "ew-resize";
  if (handle === "ne" || handle === "sw") return "nesw-resize";
  if (handle === "nw" || handle === "se") return "nwse-resize";
  return "";
}

function SelectionHandles(props: { box: { left: number; top: number; width: number; height: number } }) {
  const names = ["nw", "n", "ne", "e", "se", "s", "sw", "w"];
  return (
    <>
      {names.map((name) => {
        const spot = edgePoint(name, props.box);
        return <i key={name} className={`handle ${name}`} style={{ left: spot.x, top: spot.y }} />;
      })}
    </>
  );
}

function edgePoint(name: string, box: { left: number; top: number; width: number; height: number }) {
  const x = name.includes("w") ? box.left : name.includes("e") ? box.left + box.width : box.left + box.width / 2;
  const y = name.includes("n") ? box.top : name.includes("s") ? box.top + box.height : box.top + box.height / 2;
  return { x, y };
}

function Handles(props: {
  layer: Layer | null;
  box: { left: number; top: number; width: number; height: number };
  arrowPoints?: { x1: number; y1: number; x2: number; y2: number } | null;
}) {
  if (!props.layer || props.layer.type === "watermark" || props.layer.type === "brush") return null;
  if (props.layer.type === "mosaic" && props.layer.shape !== "rect") return null;
  if (props.layer.type === "arrow" && props.arrowPoints) {
    return (
      <>
        <i className="handle endpoint" style={{ left: props.arrowPoints.x1, top: props.arrowPoints.y1 }} />
        <i className="handle endpoint" style={{ left: props.arrowPoints.x2, top: props.arrowPoints.y2 }} />
      </>
    );
  }
  const names = props.layer.type === "arrow" ? [] : ["nw", "ne", "sw", "se"];
  return (
    <>
      {names.map((name) => {
        const spot = corner(name, props.box);
        return <i key={name} className={`handle ${name}`} style={{ left: spot.x, top: spot.y }} />;
      })}
    </>
  );
}

function corner(name: string, box: { left: number; top: number; width: number; height: number }) {
  const x = name.includes("w") ? box.left : box.left + box.width;
  const y = name.includes("n") ? box.top : box.top + box.height;
  return { x, y };
}

function ToolIcon({ name }: { name: string }) {
  const stroke = { fill: "none", stroke: "currentColor", strokeWidth: 1.8, strokeLinecap: "round" as const, strokeLinejoin: "round" as const };
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
      {name === "select" && <path {...stroke} d="M5 4.5v12.2l3.6-3.4 2.6 5.2 1.8-.9-2.6-5.2H17z" />}
      {name === "rect" && <rect {...stroke} x="4.5" y="6" width="15" height="12" rx="1.2" />}
      {name === "ellipse" && <circle {...stroke} cx="12" cy="12" r="6.6" />}
      {name === "arrow" && <path {...stroke} d="M5 19 19 5M19 5h-6M19 5v6" />}
      {name === "brush" && <path {...stroke} d="m14.2 4.8 5 5L9.2 19.8H4.2v-5zM14.2 4.8l5 5" />}
      {name === "mosaic" && (
        <>
          <rect {...stroke} x="4" y="4" width="6.5" height="6.5" rx="0.6" />
          <rect {...stroke} x="13.5" y="4" width="6.5" height="6.5" rx="0.6" />
          <rect {...stroke} x="4" y="13.5" width="6.5" height="6.5" rx="0.6" />
          <rect {...stroke} x="13.5" y="13.5" width="6.5" height="6.5" rx="0.6" />
        </>
      )}
      {name === "highlight" && <rect x="5" y="7" width="14" height="10" rx="1.2" fill="currentColor" opacity="0.85" />}
      {name === "spotlight" && (
        <>
          <circle {...stroke} cx="12" cy="12" r="7.5" />
          <circle cx="12" cy="12" r="3" fill="currentColor" />
        </>
      )}
      {name === "beautify" && (
        <>
          <rect {...stroke} x="3.5" y="4.5" width="17" height="15" rx="2.5" />
          <circle cx="7.5" cy="8.5" r="1" fill="currentColor" />
          <circle cx="10.5" cy="8.5" r="1" fill="currentColor" />
          <path {...stroke} d="M6.5 11.5h11" />
        </>
      )}
      {name === "text" && <text x="12" y="16.5" textAnchor="middle" fontSize="13" fontWeight="650" fill="currentColor">T</text>}
      {name === "number" && (
        <>
          <circle {...stroke} cx="12" cy="12" r="7" />
          <path {...stroke} d="M11 9.2c.5-.6 1-.9 1.6-.9.2 0 .4 0 .4.1v7.4" />
        </>
      )}
      {name === "watermark" && (
        <>
          <rect {...stroke} x="4" y="6" width="16" height="12" rx="1.2" />
          <path {...stroke} d="M7 10.5h10M7 14h7" />
        </>
      )}
      {name === "undo" && <path {...stroke} d="M8 8H15.5A5.5 5.5 0 1 1 15.5 19H9M8 8 4.5 4.5M8 8 4.5 11.5" />}
      {name === "redo" && <path {...stroke} d="M16 8H8.5A5.5 5.5 0 1 0 8.5 19H15M16 8l3.5-3.5M16 8l3.5 3.5" />}
      {name === "scroll" && <path {...stroke} d="M12 4v16M8 8l4-4 4 4M8 16l4 4 4-4" />}
      {name === "record" && <circle cx="12" cy="12" r="5" fill="#e23b32" />}
      {name === "rotate" && <path {...stroke} d="M19 12a7 7 0 1 1-2-4.9M19 4v4h-4" />}
      {name === "pin" && (
        <>
          <path {...stroke} d="M12 17v5" />
          <path {...stroke} d="M9 10.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V7a1 1 0 0 1 1-1 2 2 0 0 0 0-4H8a2 2 0 0 0 0 4 1 1 0 0 1 1 1z" />
        </>
      )}
      {name === "live-pin" && (
        <>
          <rect {...stroke} x="3.5" y="5" width="17" height="14" rx="2" />
          <rect x="11.5" y="11" width="6.5" height="5" rx="1" fill="currentColor" />
        </>
      )}
      {name === "save" && <path {...stroke} d="M12 4v10M8 10l4 4 4-4M5 19h14" />}
      {name === "close" && <path {...stroke} d="M7 7l10 10M17 7 7 17" />}
      {name === "check" && <path d="M6 12.5 10 16.5 18 7.5" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />}
    </svg>
  );
}

function createDraft(
  id: string,
  tool: Tool,
  point: { x: number; y: number },
  color: string,
  thickness: number,
  filled: boolean,
  block: number,
  radius: number,
  ellipse: boolean,
  mosaicMode: MosaicMode,
  mosaicShape: MosaicShape,
): Layer | null {
  switch (tool) {
    case "rect":
      return { id, type: "rect", x: point.x, y: point.y, w: 0, h: 0, color, thickness, filled, translucent: filled ? true : undefined };
    case "ellipse":
      return { id, type: "ellipse", x: point.x, y: point.y, w: 0, h: 0, color, thickness, filled, translucent: filled ? true : undefined };
    case "arrow":
      return { id, type: "arrow", x1: point.x, y1: point.y, x2: point.x, y2: point.y, color, thickness };
    case "brush":
      return { id, type: "brush", points: [point], color, thickness };
    case "mosaic":
      if (mosaicShape === "rect") {
        return { id, type: "mosaic", shape: "rect", mode: mosaicMode, points: [], radius, block, x: point.x, y: point.y, w: 0, h: 0, color };
      }
      return { id, type: "mosaic", shape: "brush", mode: mosaicMode, points: [point], radius, block, color };
    case "highlight":
      return { id, type: "highlight", x: point.x, y: point.y, w: 0, h: 0, ellipse, color };
    case "spotlight":
      return { id, type: "spotlight", x: point.x, y: point.y, w: 0, h: 0 };
    default:
      return null;
  }
}

function capturePointer(event: React.PointerEvent) {
  const target = event.currentTarget;
  if (target instanceof Element && !target.hasPointerCapture(event.pointerId)) {
    target.setPointerCapture(event.pointerId);
  }
}

function updateDraft(origin: Layer, start: { x: number; y: number }, point: { x: number; y: number }, shift: boolean): Layer {
  if (origin.type === "arrow") {
    const end = shift ? snapAngle45(origin.x1, origin.y1, point.x, point.y) : point;
    return { ...origin, x2: end.x, y2: end.y };
  }
  if (origin.type === "rect" || origin.type === "ellipse" || origin.type === "highlight" || origin.type === "spotlight" || (origin.type === "mosaic" && origin.shape === "rect")) {
    const rect = shift ? square(start.x, start.y, point.x, point.y) : normalize(start.x, start.y, point.x, point.y);
    return { ...origin, ...rect };
  }
  return origin;
}

function applyBox(origin: Layer, box: Rect, handle: string | undefined, point: { x: number; y: number }, shift = false): Layer {
  if (origin.type === "arrow") {
    if (handle === "start") {
      const next = shift ? snapAngle45(origin.x2, origin.y2, point.x, point.y) : point;
      return { ...origin, x1: next.x, y1: next.y };
    }
    if (handle === "end") {
      const next = shift ? snapAngle45(origin.x1, origin.y1, point.x, point.y) : point;
      return { ...origin, x2: next.x, y2: next.y };
    }
  }
  if (origin.type === "rect" || origin.type === "ellipse" || origin.type === "highlight" || origin.type === "spotlight" || (origin.type === "mosaic" && origin.shape === "rect")) {
    return { ...origin, ...box };
  }
  if (origin.type === "text" && handle) return resizeTextLayer(origin, box, handle);
  if (origin.type === "number") return { ...origin, x: box.x, y: box.y };
  return origin;
}

function layerScreenBox(bounds: Rect, selection: Rect, view: { left: number; top: number; width: number; height: number }) {
  const sx = view.width / Math.max(selection.w, 1);
  const sy = view.height / Math.max(selection.h, 1);
  return {
    left: view.left + (bounds.x - selection.x) * sx,
    top: view.top + (bounds.y - selection.y) * sy,
    width: Math.max(0, bounds.w * sx),
    height: Math.max(0, bounds.h * sy),
  };
}

