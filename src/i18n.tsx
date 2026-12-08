import { createContext, useContext, useEffect, useLayoutEffect, useMemo, useState, type ReactNode } from "react";
import { getSettings, onEvent, saveSettings } from "./api";
import { defaultSettings, type Settings } from "./types";

const copy = {
  tagline: ["把屏幕上的一块钉住，边看边做。", "Pin a piece of the screen and keep working."],
  capture: ["截图", "Capture"],
  history: ["历史", "History"],
  settings: ["设置", "Settings"],
  recent: ["最近", "Recent"],
  empty: ["还没有截图。", "No captures yet."],
  emptyHint: ["点击上方截图或按下快捷键开始", "Click Capture above or press your shortcut to start"],
  tray: ["关掉窗口后仍在托盘，左键图标可以再打开。", "Closing this window leaves FloatShot in the tray."],
  cancel: ["取消", "Cancel"],
  copy: ["复制", "Copy"],
  save: ["保存", "Save"],
  pin: ["贴图", "Pin"],
  livePin: ["实时浮窗", "Live Pin"],
  liveTag: ["实时", "LIVE"],
  livePaused: ["已暂停", "PAUSED"],
  livePause: ["暂停画面", "Pause"],
  liveResume: ["恢复画面", "Resume"],
  liveMinimized: ["源窗口已最小化（保留最后一帧）", "Source minimized (last frame)"],
  liveClosed: ["源窗口已关闭（保留最后一帧）", "Source closed (last frame)"],
  liveTopmost: ["置顶", "Pin on top"],
  liveAllSpaces: ["跨桌面", "All spaces"],
  liveOpacity: ["不透明度", "Opacity"],
  liveFps: ["帧率", "FPS"],
  liveScreen: ["屏幕区域", "Screen"],
  switchWindow: ["切换目标窗口", "Switch target window"],
  pickWindow: ["选择窗口...", "Choose window..."],
  ocr: ["识别文字", "OCR"],
  ocrLocal: ["本地", "Local"],
  ocrAi: ["AI", "AI"],
  translate: ["翻译", "Translate"],
  translateHint: ["用已配置的模型把英文译成中文", "Translate English to Chinese with the configured model"],
  general: ["常规", "General"],
  ai: ["AI", "AI"],
  aiModelsLoading: ["正在获取模型", "Loading models"],
  aiProvider: ["服务商", "Provider"],
  aiEndpoint: ["接口", "Endpoint"],
  aiKey: ["API Key", "API Key"],
  aiModel: ["模型", "Model"],
  aiTest: ["测试连接", "Test"],
  aiTesting: ["测试中", "Testing"],
  aiHint: ["翻译先用本地识别，再把文字发给模型。密钥只保存在本机，改完要点保存。", "Translation recognizes text locally, then sends the words to the model. The key stays on this computer. Save after editing."],
  recognizing: ["识别中", "Recognizing"],
  translating: ["翻译中", "Translating"],
  seeing: ["正在让模型看图", "Asking the model to read the image"],
  translated: ["已把图里的英文换成中文", "Replaced the English in the picture"],
  translateLocal: ["模型看不了这张图，已改用本地识别", "The model could not read the image, so local OCR was used"],
  translateEnglish: ["模型返回的仍是英文，没有盖到图上", "The model returned English, so nothing was painted"],
  translateLoose: ["译文在下面，没能按位置写回图片", "The translation is below; it could not be placed on the picture"],
  scroll: ["滚动截图", "Scroll capture"],
  scrollHint: ["滚动页面截取更多内容", "Scroll to capture more"],
  scrollAuto: ["自动滚动", "Auto scroll"],
  scrollScrolling: ["滚动中", "Scrolling"],
  scrollAutoStop: ["停止自动滚动", "Stop auto scroll"],
  scrollReverse: ["不支持反向滚动", "Reverse scroll blocked"],
  scrollEdit: ["编辑长图", "Edit"],
  scrollSave: ["保存长图", "Save"],
  scrollCopy: ["完成并复制", "Copy"],
  scrollStitched: ["已拼接", "Stitched"],
  record: ["录制", "Record"],
  recordTitle: ["区域录制", "Screen Recording"],
  recordWindowTitle: ["窗口录制", "Window Recording"],
  recordTarget: ["目标", "Target"],
  recordLockWindow: ["锁定窗口", "Lock window"],
  recordScreenArea: ["屏幕区域", "Screen area"],
  recordMinimizedPaused: ["窗口已最小化，恢复后自动继续", "Window minimized, auto-paused"],
  recordWindowHint: ["移动或遮挡该窗口不会影响录制画面", "Moving or covering this window will not affect the video"],
  recordFormat: ["格式", "Format"],
  recordAudio: ["声音", "Audio"],
  recordMute: ["关", "Off"],
  recordMic: ["麦克风", "Microphone"],
  recordSpeaker: ["扬声器", "Speaker"],
  recordCursor: ["鼠标", "Pointer"],
  recordShow: ["显示", "Show"],
  recordHide: ["隐藏", "Hide"],
  recordStart: ["开始录制", "Start recording"],
  recordGifSilent: ["GIF 不包含声音", "GIF does not contain audio"],
  recordPause: ["暂停录制", "Pause"],
  recordResume: ["继续录制", "Resume"],
  recordEnd: ["结束录制", "End"],
  recordSaving: ["正在保存…", "Saving..."],
  recordNeedFfmpeg: ["没有找到 ffmpeg，请改用 GIF 或先安装 ffmpeg", "ffmpeg was not found. Use GIF or install ffmpeg."],
  recordSpeakerHint: ["录的是正在播放的声音", "Captures what is playing"],
  undo: ["撤销", "Undo"],
  redo: ["重做", "Redo"],
  done: ["完成", "Done"],
  rect: ["矩形", "Rectangle"],
  ellipse: ["椭圆", "Ellipse"],
  arrow: ["箭头", "Arrow"],
  brush: ["画笔", "Brush"],
  mosaic: ["打码", "Mosaic"],
  mosaicPixel: ["马赛克", "Pixelate"],
  mosaicBlur: ["模糊", "Blur"],
  mosaicSolid: ["遮挡", "Redact"],
  mosaicRect: ["框选", "Box"],
  mosaicBrush: ["涂抹", "Brush"],
  highlight: ["高亮", "Highlight"],
  spotlight: ["聚光灯", "Spotlight"],
  beautify: ["窗口外观", "Window frame"],
  text: ["文字", "Text"],
  textPlain: ["纯文字", "Plain"],
  textBadge: ["色块", "Badge"],
  textFrosted: ["磨砂", "Frosted"],
  number: ["序号", "Number"],
  watermark: ["水印", "Watermark"],
  select: ["选择", "Select"],
  fill: ["填充", "Fill"],
  ellipseShape: ["椭圆高亮", "Ellipse highlight"],
  padNone: ["无", "None"],
  windowPadding: ["边距", "Padding"],
  windowRadius: ["圆角", "Radius"],
  windowHeader: ["标题栏", "Header"],
  windowShadow: ["投影", "Shadow"],
  setDefault: ["设为默认", "Set default"],
  annotate: ["标注", "Annotate"],
  closeAllPins: ["关闭全部", "Close all"],
  colorCopied: ["已复制色值", "Color copied"],
  search: ["搜索名称、标签或图中文字", "Search name, tags, or text in the image"],
  all: ["全部", "All"],
  favorite: ["收藏", "Favorites"],
  deleted: ["最近删除", "Deleted"],
  grid: ["网格", "Grid"],
  list: ["列表", "List"],
  restore: ["恢复", "Restore"],
  delete: ["删除", "Delete"],
  purge: ["清空回收站", "Empty trash"],
  trashEmpty: ["回收站是空的。先点删除，条目会进「最近删除」。", "Trash is empty. Delete captures first; they go to Deleted."],
  trashCleared: ["已永久删除 %s 张", "Permanently deleted %s"],
  export: ["导出", "Export"],
  edit: ["再编辑", "Edit again"],
  tags: ["标签，用逗号分开", "Tags, separated by commas"],
  rename: ["名称", "Name"],
  theme: ["外观", "Appearance"],
  language: ["语言", "Language"],
  auto: ["跟随系统", "Follow system"],
  light: ["浅色", "Light"],
  dark: ["深色", "Dark"],
  hotkeys: ["快捷键", "Shortcuts"],
  captureHotkey: ["截屏", "Snip"],
  captureCopyHotkey: ["截屏并自动复制", "Snip and copy"],
  windowHotkey: ["自定义截屏", "Custom snip"],
  repeatHotkey: ["重截上次区域", "Repeat last region"],
  pinHotkey: ["贴图", "Pin"],
  hidePinsHotkey: ["隐藏/显示所有贴图", "Hide or show pins"],
  pinGroupHotkey: ["切换贴图组", "Switch pin group"],
  historyHotkey: ["打开历史", "Open history"],
  copyHotkey: ["复制最近一张", "Copy latest"],
  press: ["按下组合键", "Press a shortcut"],
  unset: ["未设置", "Not set"],
  clear: ["清除", "Clear"],
  storage: ["保存位置", "Storage"],
  captureTab: ["截图与保存", "Capture & Save"],
  saveDir: ["快速保存目录", "Quick save folder"],
  browse: ["浏览…", "Browse…"],
  filenameTemplate: ["文件名模板", "Filename template"],
  filenameHint: ["支持变量：{date}、{time}、{datetime}、{width}、{height}", "Variables: {date}, {time}, {datetime}, {width}, {height}"],
  quickSave: ["保存时不弹系统窗口，直接保存到上方目录", "Quick save directly to the folder above without dialog"],
  previewCard: ["复制/保存后在屏幕角落显示预览卡片", "Show floating preview card after copy or save"],
  previewCorner: ["预览卡片位置", "Preview card corner"],
  cornerBR: ["右下角", "Bottom right"],
  cornerBL: ["左下角", "Bottom left"],
  cornerTR: ["右上角", "Top right"],
  cornerTL: ["左上角", "Top left"],
  defaultBeautify: ["默认窗口外观", "Default window frame"],
  beautifyOn: ["已启用默认窗口外观", "Default window frame enabled"],
  beautifyOff: ["未启用默认窗口外观（可在标注时按 B 开启并设为默认）", "Not enabled (press B while annotating and click Set default)"],
  reset: ["重置", "Reset"],
  openFolder: ["打开文件夹", "Open folder"],
  saveSettings: ["保存设置", "Save settings"],
  unsaved: ["有未保存的更改", "Unsaved changes"],
  saved: ["已保存", "Saved"],
  copied: ["已复制", "Copied"],
  pinned: ["已贴图", "Pinned"],
  ocrEmpty: ["没有识别到文字", "No text recognized"],
  ocrCopied: ["已复制识别出的文字", "Copied the recognized text"],
  hintPick: ["单击选中窗口（按住 Ctrl 忽略吸附），拖动框选（Shift 正方形 / Alt 中心对称 / Space 平移），C 复制色值，Ctrl+A 全屏，Esc 或右键取消。", "Click a window to select (hold Ctrl to skip snap), drag a region (Shift square / Alt center / Space pan), C copies color, Ctrl+A full screen, Esc or right-click cancels."],
  hintCopy: ["拖出区域后会直接复制到剪贴板。", "Release to copy the region to the clipboard."],
  recording: ["正在录制", "Recording"],
  stop: ["停止", "Stop"],
  crop: ["裁剪", "Crop"],
  rotate: ["旋转", "Rotate"],
  apply: ["应用", "Apply"],
  reference: ["交互参照 imjakey/shotlet，用 Tauri 重新实现。", "Interaction follows imjakey/shotlet, rebuilt with Tauri."],
  busy: ["请稍候", "Please wait"],
  noResult: ["没有匹配的截图", "No matching captures"],
  selectSome: ["先选中至少一张", "Select at least one capture"],
  selectedCount: ["已选 %s 项", "%s selected"],
  clearSearch: ["清空搜索", "Clear search"],
  details: ["详情", "Details"],
  about: ["关于", "About"],
  currentVersion: ["当前版本", "Current version"],
  latestVersion: ["最新版本", "Latest version"],
  updateAvailable: ["有新版本可下载", "Update available"],
  updateUpToDate: ["已是最新版本", "You are up to date"],
  checkUpdate: ["检查更新", "Check for updates"],
  checkingUpdate: ["正在检查", "Checking"],
  downloadUpdate: ["下载更新", "Download update"],
  downloadingUpdate: ["正在下载", "Downloading"],
  updateReady: ["已下载，正在打开安装包", "Downloaded — opening installer"],
  updateFailed: ["更新失败", "Update failed"],
  openReleasePage: ["打开发布页", "Open releases"],
} as const;

export type CopyKey = keyof typeof copy;
export type Lang = "zh" | "en";

type I18nValue = {
  settings: Settings;
  lang: Lang;
  theme: "light" | "dark";
  t: (key: CopyKey) => string;
  update: (next: Settings) => Promise<void>;
  refresh: () => Promise<void>;
};

const I18n = createContext<I18nValue | null>(null);

const SETTINGS_CACHE_KEY = "shotlet.settings.cache";

function systemLang(): Lang {
  return typeof navigator !== "undefined" && navigator.language.toLowerCase().startsWith("zh") ? "zh" : "en";
}

function systemTheme(): "light" | "dark" {
  return typeof window !== "undefined" && window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

function resolveLang(pref: string): Lang {
  return pref === "zh" || pref === "en" ? pref : systemLang();
}

function resolveTheme(pref: string): "light" | "dark" {
  return pref === "light" || pref === "dark" ? pref : systemTheme();
}

function readCachedSettings(): Settings {
  try {
    const raw = typeof localStorage !== "undefined" ? localStorage.getItem(SETTINGS_CACHE_KEY) : null;
    if (!raw) return defaultSettings;
    const parsed = JSON.parse(raw) as Partial<Settings> | null;
    if (!parsed || typeof parsed !== "object") return defaultSettings;
    return { ...defaultSettings, ...parsed };
  } catch {
    return defaultSettings;
  }
}

function writeCachedSettings(next: Settings): void {
  try {
    if (typeof localStorage !== "undefined") {
      localStorage.setItem(SETTINGS_CACHE_KEY, JSON.stringify(next));
    }
  } catch {
    // Ignore storage quota or sandbox errors.
  }
}

if (typeof document !== "undefined") {
  const initial = readCachedSettings();
  document.documentElement.dataset.theme = resolveTheme(initial.theme);
  document.documentElement.lang = resolveLang(initial.language) === "zh" ? "zh-CN" : "en";
}

export function I18nProvider({ children }: { children: ReactNode }) {
  const [settings, setSettings] = useState<Settings>(readCachedSettings);
  const [themeTick, setThemeTick] = useState(0);

  useEffect(() => {
    let cancel = false;
    let stop: (() => void) | undefined;
    const apply = (next: Settings) => {
      writeCachedSettings(next);
      if (!cancel) setSettings(next);
    };
    getSettings()
      .then(apply)
      .catch(() => { if (!cancel) setSettings(defaultSettings); });
    onEvent<Settings>("settings-changed", apply)
      .then((unlisten) => { if (cancel) unlisten(); else stop = unlisten; })
      .catch(() => undefined);
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const onChange = () => setThemeTick((value) => value + 1);
    media.addEventListener("change", onChange);
    return () => {
      cancel = true;
      stop?.();
      media.removeEventListener("change", onChange);
    };
  }, []);

  const lang = resolveLang(settings.language);
  const theme = resolveTheme(settings.theme);

  useLayoutEffect(() => {
    document.documentElement.dataset.theme = theme;
    document.documentElement.lang = lang === "zh" ? "zh-CN" : "en";
  }, [theme, lang, themeTick]);

  const value = useMemo<I18nValue>(() => ({
    settings,
    lang,
    theme,
    t: (key) => copy[key][lang === "zh" ? 0 : 1],
    update: async (next) => {
      await saveSettings(next);
      writeCachedSettings(next);
      setSettings(next);
    },
    refresh: async () => {
      const next = await getSettings();
      writeCachedSettings(next);
      setSettings(next);
    },
  }), [settings, lang, theme]);

  return <I18n.Provider value={value}>{children}</I18n.Provider>;
}

export function useI18n(): I18nValue {
  const value = useContext(I18n);
  if (!value) throw new Error("i18n");
  return value;
}
