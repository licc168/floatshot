const CURSOR_SVG = `<svg class="mac-cursor-svg" width="18" height="22" viewBox="0 0 18 22" fill="none" aria-hidden="true">
  <path d="M2.2 1.8L2.2 17.8L6.2 13.9L9.1 20.1L11.6 19L8.7 12.9L14.4 12.9L2.2 1.8Z" fill="#0F172A" stroke="#FFFFFF" stroke-width="1.6" stroke-linejoin="round"/>
</svg>`;

const CANDLES = [
  [12, 48, 36, 54, 30, 1], [26, 44, 52, 56, 38, 0], [40, 50, 38, 54, 34, 1],
  [54, 38, 28, 44, 24, 1], [68, 32, 42, 46, 26, 0], [82, 40, 26, 44, 22, 1],
  [96, 28, 35, 39, 24, 0], [110, 34, 22, 38, 18, 1], [124, 24, 30, 34, 19, 0],
  [138, 28, 16, 32, 13, 1], [152, 18, 25, 28, 15, 0], [166, 24, 14, 27, 10, 1],
  [180, 15, 21, 25, 11, 0], [194, 21, 11, 24, 8, 1], [208, 13, 18, 22, 9, 0],
  [222, 17, 9, 20, 5, 1], [236, 11, 16, 19, 6, 0], [250, 15, 6, 17, 4, 1],
];

function candlesSvg(pulseLast = false) {
  const shapes = CANDLES.map(([x, y1, y2, hi, lo, up], i) => {
    const color = up ? "#10B981" : "#EF4444";
    const top = Math.min(y1, y2);
    const h = Math.max(4, Math.abs(y2 - y1));
    const volH = 7 + ((x * 5) % 16);
    const isLast = pulseLast && i === CANDLES.length - 1;
    return `
      <line x1="${x + 3.5}" y1="${lo}" x2="${x + 3.5}" y2="${hi}" stroke="${color}" stroke-width="1.2"/>
      <rect x="${x}" y="${top}" width="7" height="${h}" rx="1" fill="${color}" class="${isLast ? "pulse-candle" : ""}"/>
      <rect x="${x}" y="${92 - volH}" width="7" height="${volH}" rx="1" fill="${color}" opacity="0.28"/>
    `;
  }).join("");
  return `
    <svg viewBox="0 0 268 96" class="tv-svg" preserveAspectRatio="none" aria-hidden="true">
      <line x1="0" y1="16" x2="268" y2="16" stroke="rgba(16,185,129,0.48)" stroke-dasharray="3 3" stroke-width="0.9"/>
      <path d="M6 52 Q 80 39, 142 32 T 262 11" fill="none" stroke="#60A5FA" stroke-width="1.4" opacity="0.85"/>
      ${shapes}
    </svg>
  `;
}

function stockHeroHtml(lang) {
  const isEn = lang === "en";
  return {
    appSource: "TradingView",
    appWork: isEn ? "Feishu Docs" : "飞书文档",
    stageClass: "bg-slate-teal",
    html: `
      <div class="hero-choreo" data-scenario="stock" data-phase="1">
        <!-- LAYER 1: SOURCE STOCK WINDOW -->
        <div class="choreo-layer source-workspace">
          <div class="mock-app-win tv-win">
            <div class="mock-win-bar">
              <div class="traffic-lights"><i></i><i></i><i></i></div>
              <span class="mock-win-title"><strong>TV TradingView</strong> · NVDA · ${isEn ? "15m Live" : "15分实时"}</span>
              <span class="mock-win-meta">${isEn ? "NASDAQ Real-time" : "盘中实时"}</span>
            </div>
            <div class="tv-subbar">
              <div class="tv-tools-top">
                <strong>NVDA +</strong><span>15m ▾</span><span>${isEn ? "Indicators" : "指标"}</span><span>▶ ${isEn ? "Live" : "实时"}</span>
              </div>
              <span class="tv-save-pill">${isEn ? "Watchlist" : "自选"}</span>
            </div>
            <div class="tv-body">
              <div class="tv-left-rail"><span>⌖</span><span>／</span><span>☰</span><span>T</span><span>☆</span></div>
              <div class="tv-chart-area">
                <div class="tv-ticker-overlay">
                  <div class="tv-sym">NVIDIA Corp (NVDA)</div>
                  <div class="tv-price"><span class="live-stock-price">188.42</span> <span class="live-stock-chg">+2.15%</span></div>
                </div>
                ${candlesSvg(true)}
                <span class="tv-axis-tag live-stock-price">188.42</span>
              </div>
              <aside class="tv-watchlist">
                <div class="tv-watch-head">${isEn ? "Tickers" : "盯盘列表"}</div>
                <div class="tv-watch-row active"><span>NVDA</span><strong class="up live-stock-chg">+2.15%</strong></div>
                <div class="tv-watch-row"><span>AAPL</span><strong class="up">+0.84%</strong></div>
                <div class="tv-watch-row"><span>TSLA</span><strong class="dn">-0.46%</strong></div>
                <div class="tv-watch-row"><span>QQQ</span><strong class="up">+1.12%</strong></div>
              </aside>
            </div>
          </div>
        </div>

        <!-- LAYER 2: OFFICE WORKSPACE (APPEARS WHEN USER SWITCHES AWAY TO KEEP WORKING) -->
        <div class="choreo-layer work-workspace">
          <div class="mock-app-win doc-work-win">
            <div class="mock-win-bar light">
              <div class="traffic-lights"><i></i><i></i><i></i></div>
              <span class="mock-win-title">📄 ${isEn ? "Q4_Launch_Plan.docx — Workspace" : "飞书文档 · Q4 产品上线方案.docx"}</span>
              <span class="mock-win-meta">${isEn ? "Editing" : "正在撰写"}</span>
            </div>
            <div class="doc-work-body">
              <aside class="doc-outline">
                <strong>${isEn ? "Outline" : "文档大纲"}</strong>
                <span class="on">1. ${isEn ? "Release Goals" : "一、核心发版目标"}</span>
                <span>2. ${isEn ? "Desktop Sync" : "二、跨桌面稳定性"}</span>
                <span>3. ${isEn ? "Launch Metrics" : "三、数据追踪指标"}</span>
              </aside>
              <div class="doc-editor-pane">
                <div class="doc-h1">${isEn ? "Q4 Release Milestone & Action Items" : "Q4 重点版本发版评审纪要"}</div>
                <p class="doc-p">${isEn ? "1. Ship non-occluding Live Pin top control bar for macOS & Windows." : "1. 完成实时浮窗顶部独立控制栏升级，零像素遮挡图表与代码。"}</p>
                <p class="doc-p">${isEn ? "2. Verify occluded window capture stays smooth across Spaces." : "2. 验证多桌面及全屏切换场景下的实时刷新与硬件录制功耗。"}</p>
                <div class="doc-active-line">
                  <span class="doc-typing">${isEn ? "3. Next sprint focuses on automated release builds" : "3. 正在同步编写下一季度上线排期与验收清单"}</span><i class="type-caret"></i>
                </div>
                <div class="doc-status-foot">
                  <span>${isEn ? "Focused in Document · Stock updates silently in top-right →" : "正在安心写文档 · 右上角行情浮窗始终保持最前实时跳动"}</span>
                </div>
              </div>
            </div>
          </div>
        </div>

        <!-- PHASE 2: BLUE F1 SELECTION MARQUEE AROUND THE KEY K-LINE AREA -->
        <div class="choreo-marquee marquee-stock">
          <span class="sel-pill-top">${isEn ? "F1 Select Stock Chart" : "F1 框选股票核心走势"}</span>
          <i class="sel-handle tl"></i><i class="sel-handle tr"></i><i class="sel-handle bl"></i><i class="sel-handle br"></i>
          <div class="choreo-action-bar">
            <span class="act-btn on">${isEn ? "Live Pin" : "实时浮窗"}</span>
            <span class="act-btn">${isEn ? "Annotate" : "标注"}</span>
            <span class="act-btn">${isEn ? "Record" : "录屏"}</span>
          </div>
        </div>

        <!-- PHASE 3 & 4: LIVE FLOATING PIN THAT DETACHES & GLIDES INTO TOP-RIGHT CORNER -->
        <div class="choreo-pip pip-stock">
          <div class="pin-top-chrome">
            <span class="pin-badge"><i class="dot-live"></i><span>${isEn ? "LIVE · NVDA" : "实时 · NVDA 行情"}</span></span>
            <span class="pin-mini-controls">
              <span class="mini-pill">15fps</span>
              <span class="mini-pill active">${isEn ? "On Top" : "置顶"}</span>
              <span class="mini-close">×</span>
            </span>
          </div>
          <div class="choreo-pip-body stock-pip-body">
            <div class="pip-stock-head">
              <strong>NVDA <span class="live-stock-price">188.42</span></strong>
              <span class="up live-stock-chg">+2.15% ▲</span>
            </div>
            ${candlesSvg(true)}
          </div>
        </div>

        <!-- CHOREOGRAPHED CURSOR -->
        <div class="choreo-cursor cursor-stock">${CURSOR_SVG}</div>
      </div>
    `,
  };
}

function videoPlayerCanvas(lang, tick = 1, compact = false) {
  const isEn = lang === "en";
  const timeStr = isEn
    ? `08:${String(42 + (tick % 16)).padStart(2, "0")} / 24:15`
    : `14:${String(26 + (tick % 30)).padStart(2, "0")} / 45:10`;
  const pct = 38 + (tick % 24);
  return `
    <div class="vid-player-canvas ${isEn ? "yt-mode" : "tx-mode"} ${compact ? "compact" : ""}">
      <svg viewBox="0 0 320 180" class="vid-cinema-svg" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
        <defs>
          <linearGradient id="${compact ? "cSkyC" : "cSkyF"}" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="#0F172A"/>
            <stop offset="55%" stop-color="#1E3A5F"/>
            <stop offset="100%" stop-color="#F59E0B" stop-opacity="0.78"/>
          </linearGradient>
        </defs>
        <rect width="320" height="180" fill="url(#${compact ? "cSkyC" : "cSkyF"})"/>
        <circle cx="238" cy="76" r="24" fill="#FDE68A" opacity="0.88"/>
        <circle cx="238" cy="76" r="36" fill="#FBBF24" opacity="0.24"/>
        <ellipse cx="78" cy="54" rx="44" ry="11" fill="#93C5FD" opacity="0.22"/>
        <path d="M0 140 L76 82 L134 118 L206 68 L286 112 L320 96 L320 180 L0 180 Z" fill="#1E293B"/>
        <path d="M0 158 L98 104 L170 138 L248 92 L320 134 L320 180 L0 180 Z" fill="#0B1120"/>
      </svg>
      ${
        isEn
          ? `<span class="vid-watermark yt">YouTube · 4K HDR</span>`
          : `<span class="vid-watermark tx">腾讯视频 · 蓝光 1080P</span>
             ${compact ? "" : `<span class="danmaku d1">边写方案边看剧太爽了！</span><span class="danmaku d2">前方名场面高能预警</span>`}`
      }
      <div class="vid-subtitle">${isEn ? "Exploring the Dolomites ridge at golden hour..." : "把喜欢的剧集放右上角，工作追剧两不误"}</div>
      <div class="vid-controls-bar">
        <div class="vid-progress-track">
          <div class="vid-progress-fill live-vid-bar" style="width: ${pct}%"></div>
        </div>
        <div class="vid-controls-row">
          <span class="vid-left-ctl">▶ &nbsp;🔊 &nbsp;<em class="live-vid-time">${timeStr}</em></span>
          <span class="vid-right-ctl">${isEn ? "CC · 4K · ⛶" : "弹幕 · 倍速 · 全屏"}</span>
        </div>
      </div>
    </div>
  `;
}

function videoHeroHtml(lang) {
  const isEn = lang === "en";
  return {
    appSource: isEn ? "Chrome · YouTube" : "腾讯视频",
    appWork: isEn ? "VS Code · Space 2" : "VS Code · 桌面 2",
    stageClass: isEn ? "bg-slate-navy" : "bg-slate-blue",
    html: `
      <div class="hero-choreo" data-scenario="video" data-phase="1">
        <!-- LAYER 1: SOURCE VIDEO APP (TENCENT VIDEO FOR ZH, YOUTUBE FOR EN) -->
        <div class="choreo-layer source-workspace">
          ${
            isEn
              ? `<div class="mock-app-win yt-video-win">
                  <div class="chrome-top">
                    <div class="traffic-lights"><i></i><i></i><i></i></div>
                    <div class="chrome-nav">‹ › ↻</div>
                    <div class="chrome-omnibox">youtube.com/watch?v=dolomites-4k</div>
                  </div>
                  <div class="yt-nav-bar">
                    <div class="yt-brand"><span class="yt-play-badge">▶</span><strong>YouTube</strong></div>
                    <div class="yt-search">Dolomites 4K Scenic Live Stream</div>
                    <span class="yt-sub-pill">Subscribe</span>
                  </div>
                  <div class="vid-app-body">
                    <div class="vid-main-col">
                      ${videoPlayerCanvas("en", 1, false)}
                      <div class="vid-meta-title">Dolomites Golden Hour 4K Scenic Flight · Live Ambient Stream</div>
                      <div class="vid-meta-sub">Alpine Cinema ✓ · 128K views · Streaming live</div>
                    </div>
                    <aside class="vid-playlist">
                      <div class="vid-list-head">Up next</div>
                      <div class="vid-ep-row active"><strong>01</strong><span>Dolomites Ridge 4K</span></div>
                      <div class="vid-ep-row"><strong>02</strong><span>Iceland Fjords Chill</span></div>
                      <div class="vid-ep-row"><strong>03</strong><span>Lo-fi Coding Beats</span></div>
                      <div class="vid-ep-row"><strong>04</strong><span>Tokyo Night Rain</span></div>
                    </aside>
                  </div>
                </div>`
              : `<div class="mock-app-win tx-video-win">
                  <div class="mock-win-bar">
                    <div class="traffic-lights"><i></i><i></i><i></i></div>
                    <span class="mock-win-title">腾讯视频 · 桌面播放器</span>
                    <span class="tx-vip-badge">VIP 臻彩</span>
                  </div>
                  <div class="tx-nav-bar">
                    <div class="tx-brand"><span class="tx-play-logo">▶</span><strong>腾讯视频</strong></div>
                    <div class="tx-nav-tabs"><span>精选</span><span class="on">纪录片</span><span>剧集</span><span>赛事直播</span></div>
                    <div class="tx-search">山河纪行 4K</div>
                  </div>
                  <div class="vid-app-body">
                    <div class="vid-main-col">
                      ${videoPlayerCanvas("zh", 1, false)}
                      <div class="vid-meta-title">《山河纪行》第 08 集 · 金色山脊全记录（4K）</div>
                      <div class="vid-meta-sub">VIP 独播 · 热度 2.8 万 · 弹幕同步开启</div>
                    </div>
                    <aside class="vid-playlist">
                      <div class="vid-list-head">选集 (12 集全)</div>
                      <div class="vid-ep-row"><strong>06</strong><span>云海日出时刻</span></div>
                      <div class="vid-ep-row"><strong>07</strong><span>峡谷星空延展</span></div>
                      <div class="vid-ep-row active"><strong>08</strong><span>金色山脊 · 播放中</span></div>
                      <div class="vid-ep-row"><strong>09</strong><span>雪线穿越全篇</span></div>
                    </aside>
                  </div>
                </div>`
          }
        </div>

        <!-- LAYER 2: SWITCHED DESKTOP TO KEEP WORKING (VS CODE / DOCS) -->
        <div class="choreo-layer work-workspace">
          <div class="mock-app-win doc-work-win dark-work">
            <div class="mock-win-bar">
              <div class="traffic-lights"><i></i><i></i><i></i></div>
              <span class="mock-win-title">${isEn ? "VS Code — app-layout.tsx (Desktop 2)" : "VS Code — 需求开发与文档核对（桌面 2）"}</span>
              <span class="mock-win-meta">${isEn ? "Space 2 Active" : "桌面 2 办公中"}</span>
            </div>
            <div class="doc-work-body">
              <div class="doc-editor-pane">
                <div class="space-chip-row">
                  <span class="space-tag-pill">${isEn ? "Switched to Space 2 · Working" : "已切到桌面 2 继续写代码 / 办公"}</span>
                  <span class="doc-meta-dim">${isEn ? "YouTube plays live in top-right" : "腾讯视频正挂在右上角实时播放"}</span>
                </div>
                <div class="doc-h1">${isEn ? "Feature Implementation & Sprint Notes" : "本周开发任务：主界面排版与文档核对"}</div>
                <p class="doc-p">${isEn ? "export function FloatingWorkspace() { return keepInCorner({ topmost: true }); }" : "1. 已把正在播放的视频画面单独框选成浮窗，去掉了四周播放列表和广告栏。"}</p>
                <p class="doc-p">${isEn ? "• Source YouTube tab can be covered or left in Space 1—corner PiP keeps playing." : "2. 切走写代码、做表格或开全屏应用，右上角照样连续流畅播放不卡顿。"}</p>
                <div class="doc-active-line">
                  <span class="doc-typing">${isEn ? "Writing code calmly while watching YouTube in the top-right corner..." : "一边写代码改需求，一边在右上角小窗追剧 / 看直播"}</span><i class="type-caret"></i>
                </div>
              </div>
            </div>
          </div>
        </div>

        <!-- PHASE 2: BLUE F1 SELECTION MARQUEE AROUND ONLY THE VIDEO PLAYER -->
        <div class="choreo-marquee marquee-video">
          <span class="sel-pill-top">${isEn ? "F1 Crop YouTube Player" : "F1 只框选腾讯视频播放画面"}</span>
          <i class="sel-handle tl"></i><i class="sel-handle tr"></i><i class="sel-handle bl"></i><i class="sel-handle br"></i>
          <div class="choreo-action-bar">
            <span class="act-btn on">${isEn ? "Live Pin" : "实时浮窗"}</span>
            <span class="act-btn">${isEn ? "Annotate" : "标注"}</span>
            <span class="act-btn">${isEn ? "Record" : "录屏"}</span>
          </div>
        </div>

        <!-- PHASE 3 & 4: LIVE VIDEO FLOATING PIN GLIDES INTO TOP-RIGHT CORNER -->
        <div class="choreo-pip pip-video">
          <div class="pin-top-chrome">
            <span class="pin-badge"><i class="dot-live"></i><span>${isEn ? "LIVE · YouTube" : "实时 · 腾讯视频"}</span></span>
            <span class="pin-mini-controls">
              <span class="mini-pill active">${isEn ? "All Spaces" : "跨桌面"}</span>
              <span class="mini-close">×</span>
            </span>
          </div>
          <div class="choreo-pip-body video-pip-body">
            ${videoPlayerCanvas(lang, 2, true)}
          </div>
        </div>

        <!-- CHOREOGRAPHED CURSOR -->
        <div class="choreo-cursor cursor-video">${CURSOR_SVG}</div>
      </div>
    `,
  };
}

export function mountHeroScenarioHtml(index, lang) {
  return index === 1 ? videoHeroHtml(lang) : stockHeroHtml(lang);
}

export function renderSandboxDesktop(mode, space, lang, tick, extraState = {}) {
  const isEn = lang === "en";
  const ocrTranslated = extraState.ocrTranslated !== false;

  if (mode === "ocr") {
    return `
      <div class="sandbox-app-win ocr-bg-win side-dock">
        <div class="mock-win-bar">
          <div class="traffic-lights"><i></i><i></i><i></i></div>
          <span class="mock-win-title">${isEn ? "In-Image AI Translate" : "图片原位英文转中文"}</span>
        </div>
        <div class="ocr-sandbox-body">
          <div class="ocr-doc-card ${ocrTranslated ? "translated" : "original"}">
            <div class="ocr-doc-head-row">
              <span class="ocr-doc-badge">${ocrTranslated ? (isEn ? "3 ZH Layers" : "已替换中文图层") : "Original EN"}</span>
              <button type="button" class="stage-inline-toggle primary" data-action="toggle-sandbox-ocr">
                ${ocrTranslated ? (isEn ? "Show Original EN" : "切换查看英文原图") : (isEn ? "Translate → ZH" : "一键原位译中文")}
              </button>
            </div>
            <div class="ocr-line-item">
              <span class="ocr-text-box ${ocrTranslated ? "replaced" : ""}">${ocrTranslated ? "零拷贝帧管线（后台直采）" : "Zero-Copy Frame Pipeline"}</span>
            </div>
            <div class="ocr-line-item">
              <span class="ocr-text-box ${ocrTranslated ? "replaced" : ""}">${ocrTranslated ? "开启 H.264 硬件加速编码" : "Enable Hardware H.264"}</span>
            </div>
            <div class="ocr-line-item">
              <span class="ocr-text-box dark-patch ${ocrTranslated ? "replaced" : ""}">${ocrTranslated ? "API 密钥仅存本机 · 不上传" : "API Keys Stay On Device"}</span>
            </div>
          </div>
        </div>
      </div>
    `;
  }

  if (mode === "scroll") {
    return `
      <div class="sandbox-app-win scroll-bg-win side-dock">
        <div class="mock-win-bar">
          <div class="traffic-lights"><i></i><i></i><i></i></div>
          <span class="mock-win-title">${isEn ? "Auto Scroll Stitch" : "自动滚动长截图"}</span>
        </div>
        <div class="scroll-sandbox-body">
          <div class="scroll-source-pane">
            <div class="scroll-sticky-bar">
              <span>${isEn ? "Sticky Header Removed" : "固定顶栏已自动去重"}</span>
            </div>
            <div class="scroll-flow-rows">
              <div class="srow"><span>#01</span><em>${isEn ? "Region Locked" : "已锁定滚动区"}</em></div>
              <div class="srow active"><span>#02</span><em>${isEn ? "Align Overlap 0px" : "误差 0px 对齐"}</em></div>
              <div class="srow"><span>#03</span><em>${isEn ? "Auto Appending" : "自动向下拼接"}</em></div>
            </div>
          </div>
          <div class="scroll-strip-pane">
            <span class="strip-tag">1280×3680</span>
            <div class="strip-preview">
              <i></i><i class="tall"></i><i></i><i class="med"></i>
            </div>
          </div>
        </div>
      </div>
    `;
  }

  if (mode === "annotate") {
    return `
      <div class="sandbox-app-win annot-bg-win side-dock">
        <div class="mock-win-bar">
          <div class="traffic-lights"><i></i><i></i><i></i></div>
          <span class="mock-win-title">${isEn ? "Beautify (B) · Spotlight" : "美化 (B) · 聚光灯 · 打码"}</span>
        </div>
        <div class="annot-bg-body beautify-demo-bg">
          <div class="beautify-outer-shell">
            <div class="beautify-inner-card">
              <div class="beautify-mini-head">
                <div class="traffic-lights"><i></i><i></i><i></i></div>
                <span>api-config.json</span>
              </div>
              <div class="beautify-spotlight-dim"></div>
              <div class="beautify-highlight-zone">
                <span class="b-num-badge">1</span>
                <span class="frosted-tag-pill">${isEn ? "Spotlight + Step ①" : "聚光灯 + 序号 ①"}</span>
              </div>
              <div class="beautify-redact-row">
                <code>key:</code>
                <span class="b-mosaic-inline">sk-••••</span>
                <span class="redact-type-tag">${isEn ? "Blur / Solid" : "马赛克/模糊"}</span>
              </div>
              <svg class="beautify-arrow-svg" viewBox="0 0 90 36" fill="none"><path d="M12 28 Q 45 8, 76 16" stroke="#EF4444" stroke-width="2.6" stroke-linecap="round"/><path d="M68 10 L78 16 L68 22" stroke="#EF4444" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg>
            </div>
          </div>
        </div>
      </div>
    `;
  }

  if (mode === "record") {
    const levelA = 45 + ((tick * 13) % 45);
    const levelB = 38 + ((tick * 19) % 52);
    return `
      <div class="sandbox-app-win agy-win rec-locked-ring side-dock">
        <div class="mock-win-bar">
          <div class="traffic-lights"><i></i><i></i><i></i></div>
          <span class="mock-win-title">● ${isEn ? "Locked Window + Audio" : "锁定窗口 + 双声道录制"}</span>
        </div>
        <div class="notes-space2-body rec-sandbox-body">
          <div class="notes-check ok">● H.264 MP4 / GIF · ${isEn ? "Auto-Pause" : "最小化自动暂停"}</div>
          <div class="audio-meter-grid">
            <div class="audio-meter-row">
              <span>${isEn ? "Speaker" : "系统内录"}</span>
              <div class="meter-track"><i style="width:${levelA}%"></i></div>
              <strong>ON</strong>
            </div>
            <div class="audio-meter-row">
              <span>${isEn ? "Mic Voice" : "麦克风"}</span>
              <div class="meter-track green"><i style="width:${levelB}%"></i></div>
              <strong>ON</strong>
            </div>
          </div>
          <div class="notes-check">${isEn ? "Zero leaks when occluded; crisp cursor." : "覆盖窗口不穿帮 · 可开关高清指针"}</div>
        </div>
      </div>
    `;
  }

  if (space === 1 && mode === "video") {
    return isEn
      ? `<div class="sandbox-app-win yt-video-win">
           <div class="yt-nav-bar"><div class="yt-brand"><span class="yt-play-badge">▶</span><strong>YouTube</strong></div><div class="yt-search">Dolomites 4K Scenic Flight</div></div>
           <div style="padding: 8px 10px; height: 150px;">${videoPlayerCanvas("en", tick, false)}</div>
         </div>`
      : `<div class="sandbox-app-win tx-video-win">
           <div class="tx-nav-bar"><div class="tx-brand"><span class="tx-play-logo">▶</span><strong>腾讯视频</strong></div><span class="tx-vip-badge">VIP 臻彩</span></div>
           <div style="padding: 8px 10px; height: 150px;">${videoPlayerCanvas("zh", tick, false)}</div>
         </div>`;
  }
  if (space === 1 && mode === "stock") {
    return `
      <div class="sandbox-app-win tv-win">
        <div class="mock-win-bar">
          <div class="traffic-lights"><i></i><i></i><i></i></div>
          <span class="mock-win-title">TradingView · NVDA (${isEn ? "Source Chart" : "源行情窗口"})</span>
        </div>
        <div class="tv-chart-area" style="padding: 10px 14px; height: 158px;">
          <div class="tv-price" style="font-size: 16px;">NVDA ${(188.42 + (tick % 6) * 0.08).toFixed(2)} <span style="font-size: 11px;">+2.15%</span></div>
          ${candlesSvg(true)}
        </div>
      </div>
    `;
  }
  return `
    <div class="sandbox-app-win doc-work-win">
      <div class="mock-win-bar light">
        <div class="traffic-lights"><i></i><i></i><i></i></div>
        <span class="mock-win-title">${isEn ? `Office Workspace · Space ${space}` : `飞书文档 · 正在别的桌面办公（桌面 ${space}）`}</span>
      </div>
      <div class="notes-space2-body light-doc">
        <div class="notes-h1 dark-ink">${isEn ? "Q4 Release Planning & Team Review" : "Q4 版本发版方案与工作清单"}</div>
        <div class="notes-check ok-dark">✓ ${isEn ? "Top-right corner streams live while you work undisturbed" : "右上角实时盯盘 / 看视频，主工作区专心办公互不干扰"}</div>
        <div class="notes-check muted-ink">${isEn ? "Adjust opacity below so the floating corner blends softly" : "下方可拖动「不透明度」把右上角小窗调成半透明继续码字"}</div>
        <div class="notes-line-bar slate w-80"></div>
        <div class="notes-line-bar slate w-60"></div>
      </div>
    </div>
  `;
}

export function renderSandboxPinPreview(mode, space, lang, fps, paused, frameCount, extraState = {}) {
  const isEn = lang === "en";
  if (mode === "video") {
    return `
      <div class="choreo-pip-body video-pip-body">
        ${videoPlayerCanvas(lang, paused ? 0 : frameCount, true)}
        <div class="mini-pin-caption" style="margin-top: 6px;">
          <span class="${paused ? "dot-amber" : "dot-green"}"></span>
          <span>${paused ? (isEn ? "Paused (video keeps playing)" : "已定格（源视频后台继续播放）") : (isEn ? `YouTube Live · ${fps} fps · Space ${space}` : `腾讯视频播放中 · ${fps} fps · 桌面 ${space}`)}</span>
        </div>
      </div>
    `;
  }

  if (mode === "ocr") {
    const translated = extraState.ocrTranslated !== false;
    return `
      <div class="mini-scene-card">
        <div class="mini-swatch-row">
          <span class="swatch-pill" style="background:#2563EB">${isEn ? "Local OCR" : "本地离线 OCR"}</span>
          <span class="swatch-pill" style="background:#10B981">${isEn ? "AI Translate" : "AI 原位翻译"}</span>
        </div>
        <div class="ocr-pin-excerpt">
          <code>${translated ? (isEn ? "3 Chinese layers rendered in-place" : "已生成 3 个原位中文可编辑图层") : "Zero-Copy Frame Pipeline..."}</code>
        </div>
        <div class="mini-scene-meta">
          <strong>${isEn ? "Extracted & Searchable in History" : "文字已提取，历史记录按图中字秒搜"}</strong>
        </div>
      </div>
    `;
  }

  if (mode === "annotate") {
    return `
      <div class="mini-scene-card">
        <div class="mini-swatch-row">
          <span class="swatch-pill" style="background:#EF4444">${isEn ? "Spotlight S" : "聚光灯 S"}</span>
          <span class="swatch-pill" style="background:#2563EB">${isEn ? "Beautify B" : "外壳美化 B"}</span>
          <span class="swatch-pill" style="background:#8B5CF6">${isEn ? "3 Redacts" : "三种打码"}</span>
        </div>
        <div class="mini-scene-meta">
          <strong>${isEn ? "Vector Layers Preserved for Re-edit" : "保留矢量图层 · 随时支持「再编辑」"}</strong>
          <span>${isEn ? "Frosted text · Auto steps · Crop & Rotate" : "磨砂字卡 · 自增序号 · 水印裁剪旋转"}</span>
        </div>
      </div>
    `;
  }

  if (mode === "scroll") {
    return `
      <div class="mini-scene-card">
        <div class="mini-swatch-row">
          <span class="swatch-pill" style="background:#0EA5E9">${isEn ? "Auto Scroll" : "自动滚动"}</span>
          <span class="swatch-pill" style="background:#10B981">${isEn ? "0px Seam" : "固定栏去重"}</span>
        </div>
        <div class="mini-scene-meta">
          <strong>${isEn ? "4.2 Screens Stitched · 1280×3680" : "已实时拼接 4.2 屏 · 1280×3680 px"}</strong>
          <span>${isEn ? "Edit long screenshot directly on finish" : "完成后可直接标注、打码或导出高清长图"}</span>
        </div>
      </div>
    `;
  }

  if (mode === "record") {
    return `
      <div class="mini-scene-card">
        <div class="mini-rec-top">
          <span class="${paused ? "tag-amber" : "tag-red"}">● ${paused ? (isEn ? "Paused" : "已暂停") : "MP4 · H.264"}</span>
          <span class="fps-chip">${fps} fps · ${isEn ? "Audio ON" : "内录+麦"}</span>
        </div>
        <div class="mini-rec-wave">
          <span style="height:45%"></span><span style="height:82%"></span><span style="height:60%"></span><span style="height:92%"></span><span style="height:55%"></span><span style="height:78%"></span>
        </div>
        <div class="mini-scene-meta">
          <span>${isEn ? `Locked target + audio · #${frameCount}` : `锁定窗口 + 双声道录制 · 帧 #${frameCount}`}</span>
        </div>
      </div>
    `;
  }

  const price = (188.42 + ((frameCount % 9) - 3) * 0.11).toFixed(2);
  return `
    <div class="choreo-pip-body stock-pip-body">
      <div class="pip-stock-head">
        <strong>NVDA <span>${price}</span></strong>
        <span class="up">+2.18% ▲</span>
      </div>
      ${candlesSvg(!paused)}
      <div class="mini-pin-caption">
        <span class="${paused ? "dot-amber" : "dot-green"}"></span>
        <span>${paused ? (isEn ? "Paused (chart unaffected)" : "已定格（源行情后台照常跳）") : (isEn ? `Top-right live · ${fps} fps · Space ${space}` : `右上角实时盯盘 · ${fps} fps · 桌面 ${space}`)}</span>
      </div>
    </div>
  `;
}

export function renderAiOcrWorkbench(tab, compareTranslated, lang) {
  const isEn = lang === "en";

  if (tab === "ocr") {
    return `
      <div class="ai-bench-grid">
        <div class="ai-win-mock">
          <div class="mock-win-bar">
            <div class="traffic-lights"><i></i><i></i><i></i></div>
            <span class="mock-win-title">${isEn ? "Detected Text Regions · 4 Lines" : "截图识别框选 · 自动切分段落行"}</span>
            <span class="ai-engine-switch">
              <strong class="on">${isEn ? "Offline OCR" : "本地离线"}</strong>
              <span>${isEn ? "AI Vision" : "大模型看图"}</span>
            </span>
          </div>
          <div class="ai-ocr-canvas">
            <div class="ocr-box-detect b1"><code>Release v0.1.0 · macOS Universal &amp; Win64</code></div>
            <div class="ocr-box-detect b2"><code>GET https://api.floatshot.local/v1/frames</code></div>
            <div class="ocr-box-detect b3"><code>Latency: 0.4ms · BackingStore: Active</code></div>
            <div class="ocr-box-detect b4"><code>Status: 200 OK · Memory: 38 MB</code></div>
          </div>
        </div>
        <div class="ai-output-panel">
          <div class="ai-out-head">
            <span>${isEn ? "Extracted Plain Text (Instant Offline)" : "识别结果（本地引擎 42ms 出字）"}</span>
            <span class="ai-copy-badge">${isEn ? "Copied ✓" : "已复制全部文本 ✓"}</span>
          </div>
          <pre class="ai-out-code">Release v0.1.0 · macOS Universal &amp; Win64
GET https://api.floatshot.local/v1/frames
Latency: 0.4ms · BackingStore: Active
Status: 200 OK · Memory: 38 MB</pre>
          <p class="ai-out-note">${isEn ? "Supports macOS Vision / Windows WinRT offline OCR out of the box, or switch to a custom OpenAI-compatible Vision model for dense code & tables." : "默认直接调用系统离线视觉引擎，零联网、零等待；遇到复杂代码块或中英混排海报，可一键切换自定义大模型看图识别。"}</p>
        </div>
      </div>
    `;
  }

  if (tab === "history") {
    return `
      <div class="ai-bench-grid">
        <div class="ai-win-mock">
          <div class="mock-win-bar">
            <div class="traffic-lights"><i></i><i></i><i></i></div>
            <span class="mock-win-title">${isEn ? "FloatShot History · Full-Text OCR Search" : "FloatShot 历史记录 · 按图中文字秒找旧截图"}</span>
            <span class="ai-hist-filters">
              <i class="on">${isEn ? "All" : "全部"}</i>
              <i>★ ${isEn ? "Favorites" : "收藏"}</i>
              <i>#API</i>
            </span>
          </div>
          <div class="ai-hist-searchbar">
            <span>🔍 ${isEn ? "Query:" : "搜索:"}</span>
            <strong>BackingStore</strong>
            <em>${isEn ? "2 OCR matches inside images" : "命中 2 张图片内含文字"}</em>
          </div>
          <div class="ai-hist-cards">
            <div class="hist-card active">
              <div class="hist-thumb"><code>NVDA · BackingStore</code></div>
              <div class="hist-meta">
                <strong>2026-12-05_1420_1280x720.png</strong>
                <span>${isEn ? "OCR Match: BackingStore: Active · 3 vector layers" : "图中文字命中「BackingStore」 · 含 3 个矢量图层"}</span>
              </div>
              <span class="hist-reedit-btn">${isEn ? "Edit Again" : "再编辑"}</span>
            </div>
            <div class="hist-card">
              <div class="hist-thumb alt"><code>Q4_Architecture</code></div>
              <div class="hist-meta">
                <strong>${isEn ? "architecture_diagram_cn.png" : "英文架构图_原位译中文.png"}</strong>
                <span>★ ${isEn ? "Favorited · #spec #architecture" : "★ 已收藏 · 标签 #架构 #原位翻译"}</span>
              </div>
              <span class="hist-reedit-btn ghost">${isEn ? "Pin" : "贴图"}</span>
            </div>
          </div>
        </div>
        <div class="ai-output-panel">
          <div class="ai-out-head">
            <span>${isEn ? "Non-Destructive Layer Re-Edit" : "保留原图 + 矢量图层文档（支持二次再编辑）"}</span>
            <span class="ai-copy-badge green">${isEn ? "Layers Intact ✓" : "图层无损保留 ✓"}</span>
          </div>
          <ul class="ai-hist-bullets">
            <li>${isEn ? "Every saved screenshot keeps the clean original base bitmap alongside editable arrows, redact masks, and translated text layers." : "每次保存截图都会同步保留干净原图与独立标注 JSON：箭头的起止点、马赛克区域与译文字号，几天后点「再编辑」依旧能拖动调整。"}</li>
            <li>${isEn ? "Search by OCR text inside the image, file name, or comma-separated tags, with Favorites and Recently Deleted trash." : "支持按图内 OCR 识别到的文字、自定义命名或标签筛选，自带收藏夹与最近删除回收站。"}</li>
          </ul>
        </div>
      </div>
    `;
  }

  // Default tab: "translate" — Interactive Before/After In-Image AI Translation
  return `
    <div class="ai-bench-grid translate-mode">
      <div class="ai-win-mock wide">
        <div class="mock-win-bar">
          <div class="traffic-lights"><i></i><i></i><i></i></div>
          <span class="mock-win-title">${isEn ? "FloatShot Editor · Replace English Text in Image" : "FloatShot 标注解图 · 一键把图中英文原位换成中文"}</span>
          <div class="ai-toolbar-pills">
            <span>${isEn ? "OCR" : "识字 OCR"}</span>
            <span>${isEn ? "AI Vision" : "AI 看图"}</span>
            <button type="button" class="stage-inline-toggle primary" data-action="toggle-ai-compare">
              ${compareTranslated ? (isEn ? "Compare: View Original EN" : "对照查看：切回英文原图") : (isEn ? "Run In-Image Translate → ZH" : "点击运行：原位译成中文")}
            </button>
          </div>
        </div>

        <div class="ai-translate-stage">
          <div class="tr-status-banner ${compareTranslated ? "done" : "raw"}">
            <span>${
              compareTranslated
                ? (isEn ? "✓ Replaced English with Chinese in-image · 4 editable layers inserted" : "✓ 已把图里的英文换成中文 · 自动取样背景抹除原文并生成可编辑图层")
                : (isEn ? "Showing original English capture · Click button top-right to translate in-place" : "当前显示英文原图 · 点击右上角蓝色按钮立即体验原位替换中文")
            }</span>
            <span class="tr-badge-chip">${compareTranslated ? (isEn ? "Translated UI" : "原位译文效果") : (isEn ? "Original UI" : "英文原图")}</span>
          </div>

          <div class="tr-sample-app">
            <div class="tr-sample-nav">
              <strong class="tr-node ${compareTranslated ? "zh-layer" : ""}">${compareTranslated ? "性能监控控制台" : "Runtime Telemetry Console"}</strong>
              <span class="tr-node pill ${compareTranslated ? "zh-layer" : ""}">${compareTranslated ? "硬件编码已开启" : "Hardware Encode ON"}</span>
            </div>
            <div class="tr-sample-cards">
              <div class="tr-mini-card">
                <small class="tr-node ${compareTranslated ? "zh-layer" : ""}">${compareTranslated ? "源窗口直采延迟" : "Source Backing-Store Latency"}</small>
                <strong>0.4 ms</strong>
                <span class="tr-node sub ${compareTranslated ? "zh-layer" : ""}">${compareTranslated ? "被遮挡或跨桌面仍保持实时刷新" : "Streams live even when occluded"}</span>
              </div>
              <div class="tr-mini-card accent-card">
                <small class="tr-node ${compareTranslated ? "zh-layer" : ""}">${compareTranslated ? "局部静态帧智能休眠" : "Idle Frame Deduplication"}</small>
                <strong>-84% CPU</strong>
                <span class="tr-node sub ${compareTranslated ? "zh-layer" : ""}">${compareTranslated ? "静止画面自动跳过传输与编码" : "Skips identical idle frames"}</span>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div class="ai-output-panel">
        <div class="ai-out-head">
          <span>${isEn ? "How In-Image Translation Works" : "为什么它比传统悬浮翻译更好用？"}</span>
          <span class="ai-copy-badge">${isEn ? "Editable Layers" : "背景无痕回填"}</span>
        </div>
        <ul class="ai-hist-bullets">
          <li><strong>${isEn ? "Matches original colors:" : "自动采样原图底色与前景色："}</strong> ${isEn ? "Samples surrounding pixels around each line box, covers the English text cleanly, and picks contrasting ink automatically." : "逐行对英文文本框四周像素采样，用原生底色抹除英文后再用高对比文字填入中文，深浅色卡片都能自然融合。"}</li>
          <li><strong>${isEn ? "True editable canvas layers:" : "生成真正的矢量文字图层："}</strong> ${isEn ? "Not a temporary popup—resize, nudge, save, or re-edit translated screenshots anytime." : "不是一关就没的临时浮层！译后可以直接复制发送、导出保存，或点「再编辑」微调译文字号。"}</li>
        </ul>
      </div>
    </div>
  `;
}
