import {
  mountHeroScenarioHtml,
  renderAiOcrWorkbench,
  renderSandboxDesktop,
  renderSandboxPinPreview,
} from "./scenes.js";

const TEXT = {
  zh: {
    brandCn: "浮影",
    navDemos: "交互演示",
    navAiOcr: "OCR 与翻译",
    navFeatures: "全部能力",
    navShortcuts: "快捷键",
    navDownload: "免费下载",
    navFaq: "常见问题",
    navCta: "免费下载",
    heroEyebrow: "按一下 F1 · 把想盯的画面钉在右上角，切走继续办公",
    heroTitle1: "边办公，边盯屏",
    heroTitle2: "框一下拖到右上角，切去哪都实时动",
    heroSubtitle: "边写文档边看股票实时 K 线，或把正在播放的腾讯视频（英文版展示 YouTube）单独框成小窗放右上角——按 F1 框一下拖到右上角，切去别的软件或桌面照样继续办公；还内置 AI 图片原位翻译、离线 OCR、自动长截图与内录录屏。",
    heroPrimaryCta: "免费下载 FloatShot",
    heroSecondaryCta: "亲自拖一拖右上角浮窗",
    trustFree: "永久免费下载 · 无订阅无内购",
    trustAiOcr: "AI 原位图片翻译 · 离线 OCR",
    trustLocal: "100% 本地运算 · Rust 内核",
    menuFile: "文件",
    menuEdit: "编辑",
    menuView: "显示",
    macClock: "周一 09:41",
    liveTopmostPill: "置顶",
    liveSpacesPill: "跨桌面",
    phase1: "源画面运行中",
    phase2: "F1 框选截图",
    phase3: "拖送到右上角",
    phase4: "切走继续办公",
    scen0: "01 · 股票行情盯盘：框选拖到右上角，切回文档继续办公",
    scen1: "02 · 腾讯视频边看边办公：框选播放画面放右上角，切走照样播",
    demosKicker: "交互演示",
    demosHeading: "不止浮窗 · 六大高频效率场景亲手试",
    demosSub: "点击模式切换工作流：除了拖拽右上角浮窗、调透明与切换桌面，还能亲手切换体验「AI 图片原位翻译」、窗口美化与自动长截图。",
    modeStockTab: "股票右上角盯盘",
    modeVideoTab: "腾讯视频角落追剧",
    modeOcrTab: "OCR 与原位翻译",
    modeAnnotTab: "聚光灯标注与美化",
    modeScrollTab: "自动滚动长截图",
    modeRecordTab: "锁定窗口 + 内录录屏",
    sourceStatus: "源窗口：后台实时直采中",
    switchSpaceBtn: "切到另一个桌面 →",
    tryLabel: "动手试一试",
    dockOpacity: "不透明度",
    dockFps: "刷新帧率",
    dockPause: "暂停浮窗",
    dockResume: "恢复实时",
    stepsTitle: "三步搞定",
    contKicker: "不遮挡 · 不断流",
    contHeading: "菜单栏放在画面上面<br />切到别的桌面照样直播",
    contDesc: "传统浮窗会把控制条盖在走势顶行或视频字幕上。FloatShot 把控制栏专门放在浮窗正上方，并结合 macOS 窗口级 Backing Store 直采与全空间穿透，即使切换到别的桌面全屏办公，右上角小窗依旧流畅同步。",
    contP1Title: "零像素遮挡顶部控制栏",
    contP1Body: "切换源窗口、暂停定格、调帧率与不透明度全部放在浮窗外上方，一像素也不挡字幕与报价。",
    contP2Title: "目标窗口可随时后台热切换",
    contP2Body: "直接在顶部控制栏下拉切回行情或视频窗口，不用再回原窗口重新框选。",
    diagApp1: "腾讯视频",
    diagSpace1: "桌面 1 · 视频正在播放",
    diagArrow: "切换桌面继续办公",
    diagApp2: "飞书文档",
    diagSpace2: "桌面 2 · 专心办公（右上角继续播）",
    diagNoteTitle: "项目进度与待办",
    diagNoteFoot: "确认负责人和截止日期。",
    diagPipBar: "实时 · 腾讯视频",
    aiKicker: "不止浮窗 · 智能识图与原位翻译",
    aiHeading: "图中英文直接原位换成中文，截图里的字句句能搜",
    aiSub: "遇到外文界面、报错堆栈或架构图，不必切窗口复制粘贴：本地离线秒提 OCR，或一键把图里的英文自动抹除并原位回填成可编辑中文。",
    aiTabTrans: "AI 图片原位翻译（英文直接变中文）",
    aiTabOcr: "本地离线 + AI 视觉双引擎 OCR",
    aiTabHist: "搜图中文字找旧图 · 图层「再编辑」",
    aiP1Title: "自动取样底色抹除，译后仍可编辑",
    aiP1Desc: "识别每行英文框并采样周围像素背景色与高对比前景色，译成中文后生成原生矢量文字图层，字号与位置都能随时拖拽微调。",
    aiP2Title: "离线优先 · 自定义接口 API Key 仅存本机",
    aiP2Desc: "日常 OCR 直接调用系统离线视觉引擎（零联网、毫秒出字）；AI 翻译与看图支持填写任何 OpenAI 兼容模型，密钥仅存在本地电脑。",
    aiP3Title: "保存后自带「再编辑」，旧图搜字秒定位",
    aiP3Desc: "所有保存截图自动建立图内 OCR 文字、命名与标签索引；保留底图与图层文档，几天后点「再编辑」仍能挪动红箭头或打码框。",
    featKicker: "全部功能特性",
    featHeading: "截、译、标、贴、录、搜，一个轻量工具全搞定",
    featSub: "不止有不遮挡实时浮窗，还囊括 AI 原位图片翻译、窗口外壳美化、三模打码、自动滚动长截图、系统内录与历史再编辑。",
    bAiInPlaceTag: "取样底色 · 原位替换",
    bOcrLocal: "本地离线",
    bOcrAi: "AI 看图",
    bSpotTag: "聚光灯 S",
    bRedactTag: "三模打码 M",
    bStitchTag: "自动滚动 · 去重顶栏",
    bAudioTag: "系统内录 + 麦克风",
    bReeditBtn: "再编辑",
    bColorCopy: "按 C 复制色值",
    bFpsNote: "支持静止帧自动跳帧省电",
    bMenuSel: "框选 / 重截上次区域",
    bMenuPin: "双组静态贴图切换",
    bMenuQuick: "无弹窗快存 + 预览卡",
    f1Title: "顶部独立控制栏",
    f1Desc: "菜单栏固定停靠在浮窗上方 36px 独立区域，不压走势图也不挡视频字幕，移出鼠标绝不卡死。",
    f2Title: "后台遮挡照样实时刷新",
    f2Desc: "直接读取源窗口 Backing Store，哪怕行情或腾讯视频被别的窗口完全盖住，右上角浮窗依然流畅播放。",
    fAiTransTitle: "AI 图片原位英文译中文",
    fAiTransDesc: "自动识别图中英文行并取样周围底色抹除，再原位回填可编辑中文图层；支持自配 OpenAI 兼容模型。",
    fOcrTitle: "离线 OCR + 大模型看图",
    fOcrDesc: "系统离线 OCR 零联网毫秒出字；复杂代码、表格或模糊海报可一键切至大模型视觉识字直接复制。",
    fBeautifyTitle: "一键窗口圆角投影美化",
    fBeautifyDesc: "按 B 键瞬间加上渐变压花背景、圆角、macOS 标题栏与立体阴影，支持自定义参数并「设为默认」。",
    f4Title: "聚光灯、三模打码与磨砂字卡",
    f4Desc: "内置聚光灯聚焦、像素马赛克/高斯模糊/纯色遮挡（框选或涂抹）、磨砂文字卡片、自增序号与水印裁剪。",
    fScrollTitle: "自动滚动去重长截图",
    fScrollDesc: "支持自动向下滚动或手动滚轮控制，实时预览接缝并自动剔除网页固定顶栏与侧栏，结束可直接再编辑。",
    f6Title: "锁定窗口 + 扬声器/麦录屏",
    f6Desc: "锁定源窗口录制 MP4 / GIF（切窗或遮挡不穿帮），支持系统内录与麦克风混录、指针显隐与最小化暂停。",
    fHistoryTitle: "历史 OCR 秒搜与「再编辑」",
    fHistoryDesc: "按图中 OCR 文字、名称或标签搜出旧截图，保留独立矢量图层随时「再编辑」，支持收藏夹与回收站。",
    fLoupeTitle: "像素放大镜与 C 键取色",
    fLoupeDesc: "框选时自带像素级坐标与放大镜，按 C 一键复制 HEX/RGB；支持「重截上次区域」与 Shift/Alt/Space 微调。",
    f3Title: "六档帧率 + 静止自动跳帧",
    f3Desc: "支持 1–60 fps 实时切换；画面静止时自动跳过编码与传帧，后台挂一排浮窗也几乎不吃 CPU。",
    f7Title: "双组贴图、预览卡与无感快存",
    f7Desc: "F3 一键把剪贴板图/色卡钉在桌面上并支持双组切换；复制保存后四角弹出预览卡片，支持命名模板一键快存。",
    cap1: "✓ Rust + Tauri 2 轻量原生",
    cap2: "✓ 跟随系统 / 深色 / 浅色外观",
    cap3: "✓ 裁剪 / 90° 旋转 / 自定义水印",
    cap4: "✓ 像素级放大镜与吸管取色",
    cap5: "✓ 复制/保存后四角悬浮预览卡",
    cap6: "✓ 命名变量模板无弹窗快存",
    scKicker: "效率热键",
    scHeading: "一按即得，全部快捷键可在设置中自定义",
    scF1Title: "冻结屏幕并框选",
    scF1Desc: "截图、AI 原位翻译、实时浮窗、滚动长截图或录屏总入口",
    scQuickTitle: "极速复制 / 自动抓窗",
    scQuickDesc: "组合键直拷选区到剪贴板，或直接捕捉光标所在窗口进入标注",
    scF3Title: "剪贴板一键贴图",
    scF3Desc: "把剪贴板里的图片、颜色代码或文本卡片瞬间钉在桌面上",
    scGroupTitle: "一键显隐与双组切换",
    scGroupDesc: "临时隐藏桌面全部贴图，或在两组贴图工作区之间秒切",
    scEditMoreTitle: "窗口美化 · 聚光灯 · 打码",
    scEditMoreDesc: "标注模式单键开关渐变圆角外壳（B）、聚光灯（S）与三模打码（M）",
    scColorTitle: "放大镜取色 · 平移选区",
    scColorDesc: "选区时按 C 复制像素 HEX/RGB 色值，按住 Space 整体平移选区",
    scToolsTitle: "单键切换全套标注工具",
    scToolsDesc: "矩形 R、椭圆 O、箭头 A、画笔 P、文字 T、序号 N、水印 W 秒切",
    scLiveTitle: "定格与关闭实时浮窗",
    scLiveDesc: "聚焦浮窗后按空格暂停最后一帧（不影响源软件），Esc 关闭",
    scWheelTitle: "滚轮缩放与透明调节",
    scWheelDesc: "纯滚轮无级缩放浮窗大小，按住修饰键滚动可调成半透明继续写文档",
    privTitle: "所有画面与密钥，永远留在你的本地设备",
    privDesc: "FloatShot（浮影）没有账号体系、不收集遥测数据。日常截图、实时浮窗与系统 OCR 100% 本地完成；仅当你主动点击「AI 看图 / 原位翻译」时，才会向你自己填写的 OpenAI 兼容接口发送当前截图区域，API Key 也只保存在本机。",
    dlKicker: "完全免费",
    dlHeading: "为你的电脑免费下载 FloatShot（浮影）",
    dlSub: "个人日常免费使用，支持 macOS 与 Windows 双平台，无广告、无内购（源码公开，严禁商业售卖或二次打包收费）。",
    dlRecommended: "当前系统推荐",
    dlMacSpec1: "支持 Apple Silicon（M1–M4）与 Intel Mac",
    dlMacSpec2: "原生 CoreGraphics 窗口直采与离线 Vision OCR",
    dlMacSpec3: "Apple VideoToolbox H.264 硬件加速与系统内录",
    dlMacBtn: "下载 macOS 安装包（.dmg）",
    dlWinSpec1: "支持 Windows 10 / 11（64 位 · WebView2）",
    dlWinSpec2: "系统原生离线文字识别 OCR（WinRT）与高清录屏",
    dlWinSpec3: "低开销 GIF 录制，安装 ffmpeg 后自动支持 MP4 与音频",
    dlWinBtn: "下载 Windows 安装包（.exe）",
    faqKicker: "常见问题",
    faqHeading: "你可能想知道",
    faqSub: "关于顶部控制栏、抗遮挡直采、AI 原位翻译与离线 OCR 的透明解答。",
    q1: "实时浮窗为什么要把菜单栏放到画面上面？",
    a1: "把 30px 工具栏放到浮窗正上方独立空间后，工具栏再也不会压住K线价格、代码第一行或视频字幕；同时彻底避免了悬停残留导致的“鼠标移出后菜单栏还留着”的问题。",
    q2: "把股票或腾讯视频拖到右上角后，切换窗口或换到别的桌面会停住吗？",
    a2: "不会。在 macOS 上 FloatShot 直接读取源窗口 Backing Store 图像，同时把浮窗注册为全空间辅助面板；即使源窗口被完全遮挡、或切换至其他全屏桌面办公，右上角浮窗依旧持续流畅同步。",
    q7: "图片原位翻译（英文变中文）和 OCR 怎么工作？需要额外收费吗？",
    a7: "FloatShot 软件本身免费无任何内购。常规「识字 OCR」默认使用系统本地离线视觉引擎，零联网秒出字；「AI 看图」与「译成中文（原位替换）」可在设置里填入任意兼容 OpenAI 的接口地址与你自己的 API Key（仅存本机），点一下即可取样背景色抹除原英文并插入可编辑中文图层。",
    q8: "保存后的截图还能修改之前画的箭头或打码吗？",
    a8: "可以！在历史记录里打开曾保存的截图并点击「再编辑」，FloatShot 会连同干净底图与矢量图层数据一起还原，箭头、马赛克、磨砂字卡和原位翻译的中文图层都能继续拖拽或删除。",
    q3: "为什么 macOS 上需要“屏幕录制”和“辅助功能”权限？",
    a3: "“屏幕录制”用于冻结屏幕进行框选、实时浮窗和长截图拼接；“辅助功能”用于让 F1 / F3 等全局单键随时唤醒截图。所有画面均纯本地实时流转，不会自动上传。",
    q4: "暂停浮窗会影响原本正在播放的腾讯视频或行情吗？",
    a4: "完全不会。按下空格或点击暂停只会把角落浮窗定格在最后一帧（同时停止采帧省电），源应用里的视频或行情继续正常运行。",
    q5: "右上角浮窗可以缩放大小、调半透明或快捷键切走吗？",
    a5: "可以。直接拖动四季角落等比缩放、滚轮无级调节尺寸，或按住 ⌘/Ctrl + 滚轮调成半透明方便同时查看后方文档内容。",
    q6: "MP4 录屏、系统内录与滚动长截图需要额外付费吗？",
    a6: "全部功能免费开放。自动/手动滚动长截图与 GIF 录屏开箱即用；系统检测到 ffmpeg（macOS 自动调用 VideoToolbox 硬件编码）时，可导出支持扬声器内录与麦克风混录的 H.264 MP4。",
    bottomTitle: "边工作，边把关键画面钉在右上角",
    bottomSub: "轻量、快速、不挡视线。一次安装，满足盯盘、AI 原位图片翻译、OCR、长截图与录屏全部日常。",
    bottomBtn: "立即免费下载 FloatShot",
    footerSlogan: "截得快，浮得稳，把想看的留在眼前",
  },
  en: {
    brandCn: "浮影",
    navDemos: "Demos",
    navAiOcr: "OCR & AI",
    navFeatures: "Features",
    navShortcuts: "Shortcuts",
    navDownload: "Download",
    navFaq: "FAQ",
    navCta: "Download Free",
    heroEyebrow: "Press F1 · Pin live views to your top-right corner & switch away",
    heroTitle1: "Keep working,",
    heroTitle2: "keep what matters pinned top-right",
    heroSubtitle: "Watch live stock candlesticks or keep a playing YouTube video floating top-right—press F1 to crop just the player, drag it to the corner, and switch apps or Spaces cleanly, with AI in-image translation, offline OCR, auto-scroll stitch & audio recording built in.",
    heroPrimaryCta: "Download FloatShot Free",
    heroSecondaryCta: "Try Top-Right PiP Sandbox",
    trustFree: "100% Free · No Subscriptions",
    trustAiOcr: "AI In-Image Translate · Offline OCR",
    trustLocal: "Local by Design · Rust Core",
    menuFile: "File",
    menuEdit: "Edit",
    menuView: "View",
    macClock: "Mon 09:41",
    liveTopmostPill: "On Top",
    liveSpacesPill: "All Spaces",
    phase1: "Source Playing",
    phase2: "F1 Crop View",
    phase3: "Drag Top-Right",
    phase4: "Switch & Work",
    scen0: "01 · Live Stock Watch: crop chart → drag top-right → edit docs",
    scen1: "02 · YouTube Top-Right PiP: crop player → drag corner → switch Spaces",
    demosKicker: "Interactive Demo",
    demosHeading: "More than Live PiP · Try 6 daily workflows live",
    demosSub: "Switch modes to drag the corner PiP across Spaces, adjust transparency, or click to preview In-Image AI Translation, Window Beautify, and Auto Scroll.",
    modeStockTab: "Stock Top-Right PiP",
    modeVideoTab: "YouTube Corner PiP",
    modeOcrTab: "OCR & In-Image Translate",
    modeAnnotTab: "Spotlight & Beautify",
    modeScrollTab: "Auto Scroll Stitch",
    modeRecordTab: "Locked Window + Audio",
    sourceStatus: "Source: Backing-store stream active",
    switchSpaceBtn: "Switch to another Space →",
    tryLabel: "Try it yourself",
    dockOpacity: "Opacity",
    dockFps: "Frame rate",
    dockPause: "Pause view",
    dockResume: "Resume live",
    stepsTitle: "3 quick steps",
    contKicker: "Zero Occlusion · Always Streaming",
    contHeading: "Controls docked above the frame.<br />Switch Spaces and keep watching.",
    contDesc: "Instead of covering the top price line or subtitles with a toolbar, FloatShot places controls strictly above the picture and reads window backing stores directly across macOS Spaces.",
    contP1Title: "Zero-pixel occlusion top bar",
    contP1Body: "Switch source windows, pause, tweak FPS or opacity from outside the frame—not a single pixel covered.",
    contP2Title: "Hot-swap background windows anytime",
    contP2Body: "Jump between your stock chart and YouTube directly from the bar without re-cropping.",
    diagApp1: "YouTube",
    diagSpace1: "Desktop 1 · Video Playing",
    diagArrow: "Switch Space & keep working",
    diagApp2: "Docs",
    diagSpace2: "Desktop 2 · Focus Work + Corner PiP",
    diagNoteTitle: "Release Roadmap & Checklist",
    diagNoteFoot: "Confirm owners and milestone dates.",
    diagPipBar: "Live · YouTube",
    aiKicker: "Smart OCR & In-Image AI Translation",
    aiHeading: "Translate English UI text in-place & search every screenshot",
    aiSub: "Extract text offline in milliseconds with system Vision OCR, or replace English paragraphs directly inside a screenshot with editable translated Chinese layers.",
    aiTabTrans: "01 · AI In-Image Translation",
    aiTabOcr: "02 · Local Offline + AI Vision OCR",
    aiTabHist: "03 · Search Text in Images & Re-Edit",
    aiP1Title: "Samples background color & creates editable layers",
    aiP1Desc: "Matches each line box's background and contrasting ink automatically, replacing English text with editable canvas layers you can resize or move anytime.",
    aiP2Title: "Offline first · User API keys stay on your device",
    aiP2Desc: "System OCR runs 100% offline. Optional AI Vision OCR & translation accept any OpenAI-compatible endpoint with API keys stored strictly locally.",
    aiP3Title: "Search inside images & re-edit layers later",
    aiP3Desc: "Every saved screenshot indexes its OCR text and tags while preserving its clean bitmap and vector layers for non-destructive re-editing.",
    featKicker: "All Capabilities",
    featHeading: "Capture, translate, annotate, pin, record, search—all in one",
    featSub: "Far more than live corner PiP: built-in in-image AI translation, window beautifier, spotlight, auto-scroll stitch, system audio recording, and history re-edit.",
    bAiInPlaceTag: "Sample bg · In-place",
    bOcrLocal: "Offline",
    bOcrAi: "AI Vision",
    bSpotTag: "Spotlight S",
    bRedactTag: "3 Redacts M",
    bStitchTag: "Auto Scroll · Strip Header",
    bAudioTag: "System Audio + Mic",
    bReeditBtn: "Edit Again",
    bColorCopy: "Press C for HEX/RGB",
    bFpsNote: "Skips identical idle frames automatically",
    bMenuSel: "Select / Repeat Last",
    bMenuPin: "Dual Pin Groups",
    bMenuQuick: "Quick Save + Card",
    f1Title: "Non-Occluding Top Bar",
    f1Desc: "A crisp 30px control strip sits cleanly above the frame so charts and subtitles stay 100% uncovered.",
    f2Title: "Updates Even When 100% Covered",
    f2Desc: "Direct CoreGraphics window capture keeps your stock or YouTube corner PiP playing behind fullscreen apps.",
    fAiTransTitle: "In-Image AI English → Chinese",
    fAiTransDesc: "Detects English lines, samples surrounding background patches, and renders editable translated Chinese layers directly in-place.",
    fOcrTitle: "Offline OCR + AI Vision",
    fOcrDesc: "Millisecond offline Vision/WinRT text recognition, plus optional OpenAI-compatible Vision model for dense code or tables.",
    fBeautifyTitle: "One-Click Window Beautifier",
    fBeautifyDesc: "Press B to wrap any screenshot in gradient padding, rounded corners, macOS title bar & shadow—with Set as Default.",
    f4Title: "Spotlight, 3 Redacts & Frosted Text",
    f4Desc: "Dim backgrounds with Spotlight, mask secrets via pixelate/blur/solid brush or box, add frosted badges, step numbers & watermarks.",
    fScrollTitle: "Auto & Manual Scroll Stitch",
    fScrollDesc: "Scroll automatically or by wheel with live seam preview while stripping sticky top headers and sidebars automatically.",
    f6Title: "Locked Window + System & Mic Audio",
    f6Desc: "Record locked windows in H.264 MP4 / GIF with system speaker audio, microphone mix, cursor toggle & minimize auto-pause.",
    fHistoryTitle: "OCR History Search & Re-Edit",
    fHistoryDesc: "Find past shots by text inside the image or tags, keep favorites & trash, and re-open any saved edit with intact vector layers.",
    fLoupeTitle: "Pixel Loupe & Press C Color Picker",
    fLoupeDesc: "Pixel crosshair loupe copies HEX/RGB with C, plus Repeat Last Region and Shift/Alt/Space selection modifiers.",
    f3Title: "Six Frame Rates + Idle Skip",
    f3Desc: "Pick 1 to 60 fps per view. Identical frames skip encoding automatically to save CPU and battery.",
    f7Title: "Dual Pin Groups, Preview & Quick Save",
    f7Desc: "Press F3 to float clipboard items across two workspaces, see corner preview cards, and quick-save with filename templates.",
    cap1: "✓ Rust + Tauri 2 Native Core",
    cap2: "✓ System / Dark / Light Theme",
    cap3: "✓ Crop / 90° Rotate / Watermark",
    cap4: "✓ Pixel Loupe & Color Picker",
    cap5: "✓ Corner Floating Preview Card",
    cap6: "✓ Template Quick Save Variables",
    scKicker: "Keyboard Workflow",
    scHeading: "Instant hotkeys—fully customizable in Settings",
    scF1Title: "Freeze Screen & Select",
    scF1Desc: "Single entry for screenshots, AI in-image translation, Live Pin, Scroll Stitch, or Recording",
    scQuickTitle: "Quick Copy / Window Grab",
    scQuickDesc: "Copy selection straight to clipboard or snap the window under your cursor",
    scF3Title: "Pin Clipboard to Screen",
    scF3Desc: "Float clipboard images, color swatches, or text cards above every window",
    scGroupTitle: "Show/Hide & Dual Groups",
    scGroupDesc: "Toggle all static pins out of sight or swap between two separate pin workspaces",
    scEditMoreTitle: "Beautify · Spotlight · Redact",
    scEditMoreDesc: "Toggle gradient window frames (B), Spotlight focus (S), and 3 redact modes (M)",
    scColorTitle: "Pick HEX Color · Pan Region",
    scColorDesc: "Press C on capture to copy pixel HEX/RGB, or hold Space to pan your selection box",
    scToolsTitle: "1-Key Annotation Tools",
    scToolsDesc: "Switch Rect (R), Ellipse (O), Arrow (A), Brush (P), Text (T), Step (N), Watermark (W)",
    scLiveTitle: "Freeze Last Frame / Close",
    scLiveDesc: "Press Space to pause a live view cleanly without affecting the source window",
    scWheelTitle: "Wheel Zoom & Opacity",
    scWheelDesc: "Scroll wheel resizes smoothly; hold modifier + wheel to adjust transparency",
    privTitle: "Your screens and API keys stay strictly on your machine",
    privDesc: "FloatShot has zero accounts and zero telemetry. Screenshots, Live Pins, and system OCR run 100% locally; only when you click AI Vision or In-Image Translate does FloatShot call your own configured OpenAI-compatible endpoint using locally saved keys.",
    dlKicker: "Free Forever",
    dlHeading: "Download FloatShot for macOS & Windows",
    dlSub: "Free for everyday use on macOS & Windows—no ads or subscriptions. Source-available under Commons Clause (commercial sale or paid repackaging prohibited).",
    dlRecommended: "Recommended for your OS",
    dlMacSpec1: "Apple Silicon (M1–M4) & Intel Mac support",
    dlMacSpec2: "CoreGraphics live capture & offline Vision OCR",
    dlMacSpec3: "Apple VideoToolbox H.264 MP4 & system audio capture",
    dlMacBtn: "Download for macOS (.dmg)",
    dlWinSpec1: "Windows 10 / 11 (64-bit · WebView2)",
    dlWinSpec2: "Built-in Windows WinRT OCR & crisp cursor recording",
    dlWinSpec3: "Lightweight GIF recording + MP4 & audio with ffmpeg",
    dlWinBtn: "Download for Windows (.exe)",
    faqKicker: "FAQ",
    faqHeading: "Good to know",
    faqSub: "Clear answers on the top bar, background streaming, AI in-image translation, offline OCR & re-editing.",
    q1: "Why is the Live Pin toolbar placed above the floating picture?",
    a1: "Reserving a 36px header zone directly above the canvas keeps 100% of your charts, code, and subtitles uncovered, and eliminates hover-focus sticking.",
    q2: "Will stock charts or YouTube pause when I switch windows or Spaces?",
    a2: "No. On macOS, FloatShot captures the source window backing store directly and attaches live pins to all Spaces, so corner streams stay live while you work elsewhere.",
    q7: "How do In-Image AI Translation and OCR work? Do they cost extra?",
    a7: "FloatShot itself is 100% free. Regular OCR uses your OS offline Vision/WinRT engine locally. For AI Vision OCR and In-Image English-to-Chinese replacement, simply enter your own OpenAI-compatible API endpoint and key in Settings (stored strictly on-device).",
    q8: "Can I adjust arrows, mosaic, or translated text after saving a screenshot?",
    a8: "Yes! Open any saved item in History and click Edit Again—FloatShot restores both the clean base image and all editable vector layers.",
    q3: "Why does macOS ask for Screen Recording and Accessibility access?",
    a3: "Screen Recording lets FloatShot freeze displays and stream live views locally; Accessibility lets global hotkeys like F1 and F3 fire reliably.",
    q4: "Does pausing a live view pause my original YouTube video or chart?",
    a4: "No. Pausing freezes only the corner view on its last frame while your background video keeps playing.",
    q5: "Can I resize or make the top-right corner window semi-transparent?",
    a5: "Yes! Drag corners to scale proportionally, scroll the mouse wheel, or hold ⌘/Ctrl + wheel to adjust opacity cleanly while typing behind it.",
    q6: "Are MP4 recording, system audio, and scroll stitching free too?",
    a6: "Yes, every feature is free. GIF capture and auto/manual scroll stitching work out of the box; MP4 and audio mixing unlock automatically with ffmpeg/VideoToolbox.",
    bottomTitle: "Keep working while your key views stay in sight",
    bottomSub: "Fast, lightweight, zero occlusion—ready for corner monitoring, in-image translation, OCR, scroll stitch & recording.",
    bottomBtn: "Download FloatShot Free",
    footerSlogan: "Capture fast. Float live. Keep what matters in view.",
  },
};

const SANDBOX_MODES = {
  stock: {
    index: "01",
    badge: { zh: "实时 · NVDA 股票看盘", en: "LIVE · NVDA Chart" },
    heading: { zh: "股票盯盘浮窗 · 放右上角边办公边看", en: "Stock Corner PiP · Watch While Working" },
    desc: {
      zh: "按 F1 只框出 K 线和报价这一块，拖动放到屏幕右上角。切去写方案、看代码或开全屏应用，右上角走势照样实时跳动；滚轮就能缩放到合适大小。",
      en: "Crop just the candlestick chart and quote, park it top-right, and work normally in your docs or IDE while the chart streams live.",
    },
    steps: {
      zh: [
        "在行情软件中按 F1，框选核心走势图与报价数字，点击「实时浮窗」",
        "把生成的浮窗拖到右上角（30px 独立菜单栏在上方，不挡任何价位线）",
        "切换到文档或浏览器继续办公，⌘/Ctrl + 滚轮可随时调成半透明",
      ],
      en: [
        "Press F1 over TradingView, crop the chart, and click Live Pin",
        "Drag the compact PiP into the top-right corner (top bar never covers price lines)",
        "Switch back to your office app—use Ctrl/⌘ + wheel to dial opacity anytime",
      ],
    },
    footnote: {
      zh: "小技巧：点击「切到另一个桌面 →」可体验从源行情窗口切换到办公桌面的效果。",
      en: "Tip: Click 'Switch to another Space →' to simulate jumping from TradingView to your office Space.",
    },
  },
  video: {
    index: "02",
    badge: { zh: "实时 · 腾讯视频", en: "LIVE · YouTube" },
    heading: { zh: "视频右上角画中画 · 边办公边看", en: "YouTube Top-Right PiP · Watch While Working" },
    desc: {
      zh: "正在看腾讯视频但要切去写代码或做表格？按 F1 只框选中间视频播放器，去掉四周弹幕栏与推荐列表，把小窗拖到右上角，切去任何桌面都能继续播。",
      en: "Crop only the 16:9 YouTube player with F1—stripping away sidebars and comments—drag it to the top-right corner, and keep working in any Space.",
    },
    steps: {
      zh: [
        "在腾讯视频播放页按 F1，只框选 16:9 视频播放画面并点击「实时浮窗」",
        "将纯净小窗拖到屏幕右上角（30px 工具栏在画框上方，不压字幕）",
        "切去别的软件或全屏桌面继续办公，也可随时调透明或按空格定格",
      ],
      en: [
        "Press F1 on YouTube, crop strictly the 16:9 video player, and click Live Pin",
        "Drag the clean mini player to the top-right corner (toolbar sits above subtitles)",
        "Switch to VS Code or Docs and adjust opacity or pause cleanly anytime",
      ],
    },
    footnote: {
      zh: "英文版官网对应切换为 YouTube 播放画面；桌面端均采用底层窗口直采，源窗口被遮挡照样播放。",
      en: "Chinese locale showcases Tencent Video; macOS backing-store capture keeps background playback live even when covered.",
    },
  },
  ocr: {
    index: "03",
    badge: { zh: "AI 原位翻译 · OCR", en: "AI Translate · OCR" },
    heading: { zh: "离线 OCR 识字 + AI 英文原位翻译成中文", en: "Offline OCR + In-Image English → Chinese" },
    desc: {
      zh: "点击左侧窗口右上角的对照按钮亲自试试：FloatShot 会识别图中英文行、自动取样底色抹除原英文，并原位填入字号自适应的可编辑中文图层。",
      en: "Click the toggle inside the window to compare: FloatShot detects English lines, samples surrounding pixels, and renders editable Chinese layers directly in-place.",
    },
    steps: {
      zh: [
        "按 F1 框选任意英文网页、报错截图或论文图表，点击「识字 OCR」或「译成中文」",
        "日常提取文字走系统离线引擎（不联网毫秒完成）；原位翻译可配任意兼容模型",
        "生成后文字自动存入历史索引，支持按图中文字秒搜并「再编辑」",
      ],
      en: [
        "Press F1 over any English UI or paper, then click OCR or Translate to Chinese",
        "Local OS Vision OCR extracts text offline; custom OpenAI models power AI Vision & translation",
        "Extracted text is indexed in History automatically so you can search inside images later",
      ],
    },
    footnote: {
      zh: "点击预览窗口右上角按钮，可在「英文原图」与「AI 原位中文图层」之间切换对比。",
      en: "Use the button in the mock window header to flip between Original EN and In-Image ZH.",
    },
  },
  annotate: {
    index: "04",
    badge: { zh: "美化 B · 聚光灯", en: "Beautify · Spot" },
    heading: { zh: "一键窗口美化、聚光灯与三模隐私打码", en: "Window Beautify, Spotlight & 3-Mode Redact" },
    desc: {
      zh: "按 B 秒加渐变压花外框与圆角阴影，按 S 打出聚光灯聚焦重点，按 M 在像素马赛克、高斯模糊与纯色遮挡间切换（均支持框选或涂抹）。",
      en: "Press B for gradient rounded frames, S for Spotlight focus, or M to switch pixelate, Gaussian blur, and solid block redaction (box or brush).",
    },
    steps: {
      zh: [
        "按 F1 捕捉窗口后，按下 B 一键开启渐变压花圆角外壳（支持设为默认）",
        "使用聚光灯（S）压暗无关干扰，再用三种打码模式遮盖 Token 等敏感信息",
        "加上磨砂玻璃字卡、自增序号 ①②③ 与水印后，保留矢量图层存入历史方便「再编辑」",
      ],
      en: [
        "Press B in Annotator to wrap screenshots in gradient padding, macOS chrome & shadow",
        "Highlight key areas with Spotlight (S) and mask tokens using Pixelate, Blur, or Solid Redact",
        "Add frosted badges, auto steps ①②③, crop/90° rotate, or watermark—layers stay editable",
      ],
    },
    footnote: {
      zh: "所有标注对象均保存为独立图层数据，日后在历史记录点「再编辑」仍可拖动修改。",
      en: "All vector shapes stay intact in History so you can re-open and move layers anytime.",
    },
  },
  scroll: {
    index: "05",
    badge: { zh: "自动滚动 · 长截图", en: "Auto Scroll Stitch" },
    heading: { zh: "自动 / 手动双模滚动长截图 · 智能去重固定栏", en: "Auto & Manual Scroll Capture · Sticky Strip Removal" },
    desc: {
      zh: "聊天记录、长文档或网页一眼截不下？开启「长截图」后支持全自动向下滚动或手动滚轮控制，实时预览接缝并自动剔除顶部/侧边固定栏。",
      en: "Capture endless chats or docs with Auto Scroll or manual wheel control—FloatShot aligns frames seamlessly and strips sticky headers automatically.",
    },
    steps: {
      zh: [
        "按 F1 框选长页面的内容滚动区，点击工具栏「长截图」",
        "选择自动滚动解放双手，或自行轻推滚轮，右侧实时预览拼接长图",
        "点击完成可立即进入编辑器继续标注、AI 翻译、打码或导出保存",
      ],
      en: [
        "Press F1 over a scrollable viewport and click Scroll Stitch",
        "Let Auto Scroll drive for you or scroll manually with live stitched preview",
        "Open the finished tall image directly in Editor for annotations, OCR, or export",
      ],
    },
    footnote: {
      zh: "遇到无法自动滚的特殊自绘窗口，可无缝切换手动滚轮拼接模式。",
      en: "Works seamlessly on both standard native views and custom wheel-driven panes.",
    },
  },
  record: {
    index: "06",
    badge: { zh: "录制 · 锁定 + 内录", en: "REC · Window + Audio" },
    heading: { zh: "锁定源窗口 + 扬声器内录 & 麦克风录屏", en: "Locked Window Recording + System & Mic Audio" },
    desc: {
      zh: "录教程或录 Bug 再也不怕弹窗抢镜。锁定窗口录制时不仅只采目标窗口、切窗不穿帮，还支持同时录制系统扬声器声音与麦克风讲解。",
      en: "Record a locked background target in H.264 MP4 or GIF with zero popup leaks, simultaneous system audio & microphone capture, and cursor toggle.",
    },
    steps: {
      zh: [
        "按 F1 选中目标窗口后点「录屏」，确认开启「锁定窗口」防遮挡串画面",
        "勾选「系统扬声器内录」或「麦克风人声」，自由开关高亮鼠标指针",
        "录制中可随意切换或覆盖其他应用；窗口最小化自动暂停，恢复即续录",
      ],
      en: [
        "Press F1 on a window, choose Record, and verify Locked Window mode",
        "Enable System Speaker Audio, Microphone voiceover, and optional crisp cursor",
        "Switch apps freely without leaks; minimizing target window pauses and resumes cleanly",
      ],
    },
    footnote: {
      zh: "macOS 原生调用 Apple VideoToolbox H.264 硬件编码，发热量极低。",
      en: "Uses Apple VideoToolbox hardware H.264 on macOS for whisper-quiet thermal efficiency.",
    },
  },
};

function currentLang() {
  return document.documentElement.dataset.lang === "en" ? "en" : "zh";
}

function applyTranslations(lang) {
  document.documentElement.dataset.lang = lang;
  document.documentElement.lang = lang === "en" ? "en" : "zh-CN";
  document.title =
    lang === "en"
      ? "FloatShot — Live Corner PiP, In-Image AI Translate, Offline OCR & Recorder"
      : "FloatShot（浮影）— 实时浮窗、AI 图片原位翻译、离线 OCR 与全能截录工具";
  try {
    localStorage.setItem("floatshot-lang", lang);
  } catch (_) {}

  const dict = TEXT[lang];
  document.querySelectorAll("[data-i18n]").forEach((el) => {
    const key = el.getAttribute("data-i18n");
    if (key && dict[key]) {
      if (dict[key].includes("<br")) {
        el.innerHTML = dict[key];
      } else {
        el.textContent = dict[key];
      }
    }
  });

  const langLabel = document.getElementById("lang-label");
  if (langLabel) langLabel.textContent = lang === "en" ? "简中" : "EN";
}

function initThemeToggle() {
  const btn = document.getElementById("theme-toggle");
  btn?.addEventListener("click", () => {
    const next = document.documentElement.dataset.theme === "light" ? "dark" : "light";
    document.documentElement.dataset.theme = next;
    try {
      localStorage.setItem("floatshot-theme", next);
    } catch (_) {}
  });
}

function initHeroChoreography() {
  let activeScenario = 0;
  let phase = 1;
  let tick = 1;
  let scenarioMeta = { appSource: "TradingView", appWork: "飞书文档" };
  let phaseTimer = 0;

  const tabs = Array.from(document.querySelectorAll(".scenario-tab"));
  const phasePills = Array.from(document.querySelectorAll(".step-pill"));
  const stage = document.getElementById("hero-stage");
  const outer = document.getElementById("hero-desktop-stage");
  const appLabel = document.getElementById("hero-menubar-app");

  const PHASE_DURATIONS = { 1: 1500, 2: 2000, 3: 1700, 4: 3400 };

  function syncPhaseUi() {
    const choreo = stage?.querySelector(".hero-choreo");
    if (choreo) choreo.setAttribute("data-phase", String(phase));
    phasePills.forEach((pill) => {
      const p = Number(pill.getAttribute("data-phase"));
      pill.classList.toggle("active", p === phase);
    });
    if (appLabel) {
      appLabel.textContent = phase === 4 ? scenarioMeta.appWork : scenarioMeta.appSource;
    }
  }

  function scheduleNext() {
    window.clearTimeout(phaseTimer);
    phaseTimer = window.setTimeout(() => {
      if (phase < 4) {
        phase += 1;
        syncPhaseUi();
        scheduleNext();
      } else {
        activeScenario = (activeScenario + 1) % 2;
        mountScenario(activeScenario, 1);
      }
    }, PHASE_DURATIONS[phase]);
  }

  function mountScenario(idx, startPhase = 1) {
    activeScenario = idx;
    phase = startPhase;
    const lang = currentLang();
    const res = mountHeroScenarioHtml(activeScenario, lang);
    scenarioMeta = { appSource: res.appSource, appWork: res.appWork };

    tabs.forEach((t, i) => {
      const on = i === activeScenario;
      t.classList.remove("active");
      if (on) {
        void t.offsetWidth;
        t.classList.add("active");
      }
      t.setAttribute("aria-selected", String(on));
    });

    if (outer) {
      outer.classList.remove("bg-slate-blue", "bg-slate-teal", "bg-slate-navy", "bg-slate-olive");
      outer.classList.add(res.stageClass);
    }
    if (stage) stage.innerHTML = res.html;
    syncPhaseUi();
    scheduleNext();
  }

  tabs.forEach((tab, idx) => {
    tab.addEventListener("click", () => mountScenario(idx, 1));
  });

  phasePills.forEach((pill) => {
    pill.addEventListener("click", () => {
      phase = Number(pill.getAttribute("data-phase")) || 1;
      syncPhaseUi();
      scheduleNext();
    });
  });

  setInterval(() => {
    tick += 1;
    const price = (188.42 + ((tick % 7) - 2) * 0.14).toFixed(2);
    const chgVal = (2.15 + ((tick % 7) - 2) * 0.08).toFixed(2);
    document.querySelectorAll(".hero-choreo .live-stock-price").forEach((el) => {
      el.textContent = price;
    });
    document.querySelectorAll(".hero-choreo .live-stock-chg").forEach((el) => {
      el.textContent = `+${chgVal}% ▲`;
    });

    const lang = currentLang();
    const vidPct = 38 + (tick % 24);
    const vidTime =
      lang === "en"
        ? `08:${String(42 + (tick % 16)).padStart(2, "0")} / 24:15`
        : `14:${String(26 + (tick % 30)).padStart(2, "0")} / 45:10`;
    document.querySelectorAll(".hero-choreo .live-vid-time").forEach((el) => {
      el.textContent = vidTime;
    });
    document.querySelectorAll(".hero-choreo .live-vid-bar").forEach((el) => {
      el.style.width = `${vidPct}%`;
    });
  }, 950);

  mountScenario(0, 1);
  return () => mountScenario(activeScenario, phase);
}

function initInteractiveSandbox() {
  let activeMode = "stock";
  let space = 2;
  let paused = false;
  let fps = 15;
  let frameCount = 142;
  const extraState = { ocrTranslated: true };

  const modeTabs = Array.from(document.querySelectorAll(".mode-tab"));
  const stageEl = document.getElementById("sandbox-stage");
  const spaceBtn = document.getElementById("sandbox-switch-space");
  const spaceLabel = document.getElementById("sandbox-space-label");
  const desktopBg = document.getElementById("sandbox-desktop-bg");
  const pinStatus = document.getElementById("sandbox-pin-status");
  const dot = document.getElementById("sandbox-dot");
  const pinCanvas = document.getElementById("sandbox-pin-canvas");
  const opacityInput = document.getElementById("dock-opacity");
  const opacityVal = document.getElementById("dock-opacity-val");
  const fpsSelect = document.getElementById("dock-fps");
  const fpsReadout = document.getElementById("sandbox-fps-readout");
  const pauseBtn = document.getElementById("dock-pause");
  const inlinePauseBtn = document.getElementById("sandbox-pin-pause-inline");
  const topmostBtn = document.getElementById("sandbox-topmost-btn");
  const spacesBtn = document.getElementById("sandbox-spaces-btn");

  const idxEl = document.getElementById("mode-index");
  const headEl = document.getElementById("mode-heading");
  const descEl = document.getElementById("mode-desc");
  const stepsEl = document.getElementById("mode-steps");
  const footEl = document.getElementById("mode-footnote");

  function renderDesktop() {
    if (desktopBg) {
      desktopBg.innerHTML = renderSandboxDesktop(activeMode, space, currentLang(), frameCount, extraState);
    }
  }

  function renderModeDetails() {
    const lang = currentLang();
    const spec = SANDBOX_MODES[activeMode];
    if (idxEl) idxEl.textContent = spec.index;
    if (headEl) headEl.textContent = spec.heading[lang];
    if (descEl) descEl.textContent = spec.desc[lang];
    if (footEl) footEl.textContent = spec.footnote[lang];
    if (pinStatus) {
      pinStatus.textContent = paused
        ? (lang === "en" ? "PAUSED · Last Frame" : "已暂停 · 定格最后一帧")
        : spec.badge[lang];
    }
    if (dot) dot.classList.toggle("paused", paused);
    if (stepsEl) {
      stepsEl.innerHTML = spec.steps[lang]
        .map((step, i) => `<li><span>${i + 1}</span><p>${step}</p></li>`)
        .join("");
    }
    if (spaceLabel) {
      spaceLabel.textContent =
        space === 1
          ? (lang === "en" ? "Space 1 · Source Window" : "桌面 1 · 源软件所在桌面")
          : (lang === "en" ? "Space 2 · Office Doc Workspace" : "桌面 2 · 切换后的办公桌面");
    }
    if (pauseBtn) {
      pauseBtn.textContent = paused ? TEXT[lang].dockResume : TEXT[lang].dockPause;
      pauseBtn.classList.toggle("paused", paused);
    }
    if (inlinePauseBtn) {
      inlinePauseBtn.textContent = paused ? "▶" : "❚❚";
      inlinePauseBtn.classList.toggle("active", paused);
    }
  }

  function renderCanvasTick() {
    if (!pinCanvas) return;
    pinCanvas.innerHTML = renderSandboxPinPreview(activeMode, space, currentLang(), fps, paused, frameCount, extraState);
  }

  modeTabs.forEach((tab) => {
    tab.addEventListener("click", () => {
      activeMode = tab.dataset.mode || "stock";
      modeTabs.forEach((t) => {
        const on = t === tab;
        t.classList.toggle("active", on);
        t.setAttribute("aria-selected", String(on));
      });
      renderModeDetails();
      renderDesktop();
      renderCanvasTick();
    });
  });

  stageEl?.addEventListener("click", (e) => {
    const toggleBtn = e.target.closest('[data-action="toggle-sandbox-ocr"]');
    if (toggleBtn) {
      extraState.ocrTranslated = !extraState.ocrTranslated;
      renderDesktop();
      renderCanvasTick();
    }
  });

  spaceBtn?.addEventListener("click", () => {
    space = space === 1 ? 2 : 1;
    renderModeDetails();
    renderDesktop();
    renderCanvasTick();
  });

  opacityInput?.addEventListener("input", () => {
    const val = Number(opacityInput.value);
    if (opacityVal) opacityVal.textContent = `${val}%`;
    if (pinCanvas) pinCanvas.style.opacity = String(val / 100);
  });

  fpsSelect?.addEventListener("change", () => {
    fps = Number(fpsSelect.value) || 15;
    if (fpsReadout) fpsReadout.textContent = `${fps} fps`;
    renderCanvasTick();
  });

  function togglePause() {
    paused = !paused;
    renderModeDetails();
    renderCanvasTick();
  }

  pauseBtn?.addEventListener("click", togglePause);
  inlinePauseBtn?.addEventListener("click", togglePause);
  topmostBtn?.addEventListener("click", () => topmostBtn.classList.toggle("active"));
  spacesBtn?.addEventListener("click", () => spacesBtn.classList.toggle("active"));

  const floating = document.getElementById("sandbox-live-pin");
  const handle = document.getElementById("sandbox-bar-handle");
  if (stageEl && floating && handle) {
    let dragging = false;
    let startX = 0;
    let startY = 0;
    let baseLeft = 0;
    let baseTop = 0;

    const beginDrag = (e) => {
      if (e.target.closest("button")) return;
      dragging = true;
      startX = e.clientX;
      startY = e.clientY;
      baseLeft = floating.offsetLeft;
      baseTop = floating.offsetTop;
      e.preventDefault();
    };

    handle.addEventListener("pointerdown", beginDrag);
    pinCanvas?.addEventListener("pointerdown", beginDrag);

    window.addEventListener("pointermove", (e) => {
      if (!dragging) return;
      const maxX = Math.max(8, stageEl.clientWidth - floating.offsetWidth - 8);
      const maxY = Math.max(48, stageEl.clientHeight - floating.offsetHeight - 8);
      const nextX = Math.min(maxX, Math.max(8, baseLeft + (e.clientX - startX)));
      const nextY = Math.min(maxY, Math.max(48, baseTop + (e.clientY - startY)));
      floating.style.right = "auto";
      floating.style.left = `${nextX}px`;
      floating.style.top = `${nextY}px`;
    });

    window.addEventListener("pointerup", () => {
      dragging = false;
    });
  }

  setInterval(() => {
    if (!paused) {
      frameCount += Math.max(1, Math.round(fps / 5));
      renderCanvasTick();
      if (activeMode === "record") {
        renderDesktop();
      }
    }
  }, 600);

  renderModeDetails();
  renderDesktop();
  renderCanvasTick();
  return () => {
    renderModeDetails();
    renderDesktop();
    renderCanvasTick();
  };
}

function initAiOcrShowcase() {
  let activeTab = "translate";
  let compareTranslated = true;

  const tabs = Array.from(document.querySelectorAll(".ai-tab"));
  const stage = document.getElementById("ai-ocr-stage");

  function render() {
    if (!stage) return;
    stage.innerHTML = renderAiOcrWorkbench(activeTab, compareTranslated, currentLang());
  }

  tabs.forEach((tab) => {
    tab.addEventListener("click", () => {
      activeTab = tab.dataset.aitab || "translate";
      tabs.forEach((t) => {
        const on = t === tab;
        t.classList.toggle("active", on);
        t.setAttribute("aria-selected", String(on));
      });
      render();
    });
  });

  stage?.addEventListener("click", (e) => {
    if (e.target.closest('[data-action="toggle-ai-compare"]')) {
      compareTranslated = !compareTranslated;
      render();
    }
  });

  render();
  return render;
}

function initShortcutsAndDownload() {
  const platBtns = Array.from(document.querySelectorAll(".plat-btn"));
  const shiftCtrlKbd = document.querySelector('[data-mod="shiftCtrl"]');
  const wheelKbd = document.querySelector('[data-mod="wheel"]');

  function setPlatform(plat) {
    platBtns.forEach((b) => b.classList.toggle("active", b.dataset.platform === plat));
    if (shiftCtrlKbd) shiftCtrlKbd.textContent = plat === "mac" ? "⇧ / ⌘" : "Shift / Ctrl";
    if (wheelKbd) wheelKbd.textContent = plat === "mac" ? "Wheel / ⌘+Wheel" : "Wheel / Ctrl+Wheel";
  }

  platBtns.forEach((b) => b.addEventListener("click", () => setPlatform(b.dataset.platform || "mac")));

  const ua = navigator.userAgent.toLowerCase();
  const isWin = ua.includes("win");
  setPlatform(isWin ? "win" : "mac");

  const macCard = document.getElementById("dl-card-mac");
  const winCard = document.getElementById("dl-card-win");
  macCard?.classList.toggle("recommended", !isWin);
  winCard?.classList.toggle("recommended", isWin);
}

document.addEventListener("DOMContentLoaded", () => {
  applyTranslations(currentLang());
  initThemeToggle();
  const refreshHero = initHeroChoreography();
  const refreshSandbox = initInteractiveSandbox();
  const refreshAiOcr = initAiOcrShowcase();
  initShortcutsAndDownload();

  const langBtn = document.getElementById("lang-toggle");
  langBtn?.addEventListener("click", () => {
    const next = currentLang() === "zh" ? "en" : "zh";
    applyTranslations(next);
    refreshHero();
    refreshSandbox();
    refreshAiOcr();
  });
});
