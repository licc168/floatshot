<div align="center">

<img src="website/favicon.svg" width="64" height="64" alt="" />

# FloatShot · 浮影

**Capture fast. Float live. Keep what matters in view.**

A lightweight, native macOS & Windows utility for **cross-Space corner Live PiP**, **in-image AI translation**, **offline OCR**, **window beautification**, **auto-scroll stitching**, and **locked-window recording**—built with Tauri 2, Rust, and React.

`v0.1.0` · `macOS 13+` · `Windows 10/11` · `Rust + Tauri 2` · `100% Local First` · [`Commons Clause`](./LICENSE)

[**Download Releases**](https://github.com/licc168/floatshot/releases/latest) · [**Interactive Website**](https://licc168.github.io/floatshot/?lang=en) · [简体中文](./README.md) | **English**

[Why FloatShot](#-why-floatshot) · [Core Capabilities](#-core-capabilities) · [Installation](#-installation--first-launch) · [Shortcuts](#-keyboard-shortcuts) · [Privacy](#-local-by-design-privacy) · [Architecture & Dev](#️-architecture--local-development) · [License](#-license-no-commercial-sale)

<br/>

<img src="docs/assets/readme-hero-en.gif" width="760" alt="FloatShot Workflow Animation: F1 Crop to Top-Right Live Corner PiP Across Spaces" />

</div>

---

## 💡 Why FloatShot?

Most screenshot and floating-window utilities solve one piece of the puzzle while breaking another in daily work:

- **Switching apps loses sight of what is running**: Switch into full-screen docs or another virtual Space and you lose visibility into your live stock candlesticks, agent build logs, or a playing YouTube stream—jumping back and forth breaks deep focus.
- **Conventional PiP bars cover the picture**: Floating control bars inside the top edge obscure line 1 of code, price headers, or video subtitles—and hover-reveal bars often stick awkwardly after your cursor leaves.
- **Foreign screenshots still require tedious copy-translate trips**: Copying OCR text into an external translator doesn't tell you where translated labels belong inside a complex UI diagram or colored badge.
- **Flattened exports cannot be edited later**: Once a screenshot is saved, moving a misplaced arrow or uncovering a censored field forces you to re-capture from scratch—and scroll stitching, audio recording, or gradient frames often require three separate paid tools.

**FloatShot (浮影)** unifies everything behind one shortcut (`F1`): **freeze the screen, annotate or translate text in-place inside the image, or drag any cropped region into a top-right Live Pin with a 36px external control bar above the canvas**—driven by a Rust multi-crate core, 100% free, zero ads, and local first.

---

## 🖋️ Name & Icon

- **FloatShot（浮影）**: *"Float"* reflects always-on-top live corner streams and dual-group static pins across every virtual Space; *"Shot"* captures instant multi-monitor freezing, in-place vector markups, scroll stitching, and clean window recording.
- **Icon**: A cropped screen corner cradling a crisp window with an independent green-lit control pill floating **above** the frame—symbolizing **zero pixel occlusion**.

---

## ✨ Core Capabilities

### 1. Top-Right Live PiP & Zero-Occlusion Control Bar
- **Controls strictly above the frame (`36px` dedicated header zone)**: Never covers stock ticker lines, top code rows, or subtitles—and eliminates hover-focus sticking completely.
- **Streams even when 100% covered or across Spaces**: On macOS, FloatShot reads directly from source window backing stores (`CoreGraphics`) and attaches Live Pins as all-Spaces utility panels, keeping corner views live behind full-screen apps.
- **Six frame rates + idle frame skip**: Switch live between `1 / 5 / 10 / 15 / 30 / 60 fps`; identical frames automatically skip transfer and encoding to keep CPU overhead negligible.
- **Fluid manipulation**: Scroll wheel proportionally resizes with edge-locked aspect ratio, `⌘ / Ctrl + wheel` adjusts opacity smoothly, `Space` freezes the last frame without pausing the source app, and source windows hot-swap from the bar dropdown.

### 2. Offline OCR & In-Image AI Translation
- **Dual-Engine OCR (Local Offline + AI Vision)**: Extracts text in milliseconds with zero network access using native **macOS Vision** or **Windows WinRT**, with optional custom **OpenAI-compatible Vision model** support for dense code blocks or mixed typography.
- **In-Image English → Chinese Replacement**: Detects English text line boxes inside screenshots, **samples surrounding background pixels to cover original text seamlessly**, picks contrasting ink automatically, and inserts **editable vector text layers** directly in place.

<p align="center">
  <img src="docs/assets/readme-ai-ocr-en.gif" width="760" alt="FloatShot Window Beautify, Privacy Redact & In-Image AI Translation Animation" />
</p>

### 3. In-Place Annotation, Spotlight & One-Click Window Beautifier
- **Complete vector toolset**: Rectangle (stroke/filled), Ellipse, Tapered Arrow, Freehand Brush, independent-palette Highlighter, auto-increment Step Badges `①②③` (renumbers cleanly on delete), custom Watermark, Crop, and 90° Rotation.
- **Three Redact Modes (`M`)**: **Pixelate mosaic**, **Gaussian blur**, and **Solid block**, supporting both rectangular drag and freehand brush painting.
- **Spotlight (`S`)**: Dim surrounding screen noise while keeping one or more focus zones illuminated.
- **Three Text Card Styles (`T`)**: Plain text, solid color badge, and frosted-glass pill.
- **One-Click Window Beautifier (`B`)**: Wraps screenshots in gradient padding, rounded corners, macOS window chrome, and soft drop shadows (with customizable defaults).
- **Precision selection helpers**: Live pixel **Loupe** with cursor coordinates, press `C` during capture to copy pixel **HEX / RGB**, **Repeat Last Region**, plus `Shift` (square), `Alt` (center symmetric), and `Space` (pan selection).

### 4. Auto & Manual Scroll Capture
- Supports both **hands-free Auto Scroll** and **manual wheel stitching** with live vertical preview.
- Automatically detects and strips sticky navbars and fixed sidebars without duplicate seams; open finished long screenshots straight into Annotator.

### 5. Locked-Window Recording + System & Microphone Audio
- **Zero-leak locked window recording**: Target a single app window and alt-tab freely—foreground popups never enter the recording, and minimizing pauses and resumes automatically.
- **Hardware MP4 / GIF + dual audio mixing**: Exports hardware-accelerated **H.264 MP4** (Apple VideoToolbox on macOS, `ffmpeg` auto-detected on Windows) and lightweight **GIF**, with simultaneous **system speaker audio + microphone voice** and optional crisp cursor rendering.

### 6. Dual Pin Groups, Corner Preview Card & History Re-Edit
- **Dual Clipboard Pin Workspaces (`F3`)**: Float clipboard images, swatch cards, or text snippets on screen; toggle visibility (`Shift + F3`) or swap between two separate pin workspaces (`Ctrl + F3`).
- **Corner Floating Preview Card & Template Quick Save**: Shows a subtle corner confirmation card after copying or saving, and supports dialog-free Quick Save with template variables like `{datetime}_{width}x{height}`.
- **Full-Text OCR History Search & Non-Destructive "Edit Again"**: Search past screenshots by text inside images, file names, or comma tags, organize with Favorites & Trash, and re-open any saved item with intact base pixels and editable vector layers via **Edit Again**.

---

## 📦 Installation & First Launch

Download installers from [**GitHub Releases**](https://github.com/licc168/floatshot/releases/latest) or explore the [**Interactive Official Website**](https://licc168.github.io/floatshot/?lang=en).

### macOS (Apple Silicon M1–M4 & Intel)
1. Download the `.dmg` installer and drag **FloatShot** into `/Applications`.
2. Since release builds are not Apple-notarized yet, if Gatekeeper blocks the first launch, click **Open Anyway** in **System Settings → Privacy & Security**, or clear the quarantine attribute in Terminal:
   ```bash
   xattr -dr com.apple.quarantine /Applications/FloatShot.app
   ```

### Windows (Windows 10 / 11 · 64-bit)
1. Run the `.msi` or `.exe` installer (uses built-in WebView2).
2. WinRT offline OCR and GIF recording work out of the box; install `ffmpeg` on `PATH` to enable MP4 and audio capture.

### System Permissions

| Permission | Purpose | Required |
| :--- | :--- | :--- |
| **Screen Recording** | Freeze multi-monitor frames for capture, stream live backing stores, stitch scrolling pages, and record locked windows | Yes |
| **Accessibility** | Listen for global shortcuts (`F1` / `F3`) and drive Auto Scroll | Yes |
| **Microphone** | Capture voiceover only when microphone toggle is enabled during recording | Optional |

---

## ⌨️ Keyboard Shortcuts

### Global Shortcuts (Customizable in Settings)

| Shortcut | Action |
| :--- | :--- |
| `F1` | Freeze displays and open region selection (Screenshot / Live Pin / AI Translate / Scroll / Record) |
| `Ctrl / ⌘ + F1` | Drag region and copy straight to clipboard |
| `Shift + F1` | Grab the window under cursor directly into Annotator |
| `F3` | Pin clipboard image, color swatch, or text onto desktop |
| `Shift + F3` | Toggle visibility of active static pin group |
| `Ctrl + F3` | Swap between static pin Group 0 and Group 1 |

### Capture, In-Place Annotator & Live Pin Controls

| Key / Gesture | Action |
| :--- | :--- |
| `R` / `O` / `A` / `P` / `H` | Rectangle / Ellipse / Arrow / Brush / Highlighter |
| `M` / `S` / `T` / `N` / `W` / `V` | Redact (3 modes) / Spotlight / Text / Step Badge / Watermark / Select |
| `B` | Toggle **Window Beautifier** gradient frame & shadow |
| `C` | Copy pixel `HEX / RGB` color under loupe during selection |
| `Shift` / `Alt` / `Space` | Lock square / resize from center / pan selection box while dragging |
| `Space` (on focused Live Pin) | Freeze / resume last live frame without touching source window (`Esc` closes) |
| `Wheel` / `⌘+Wheel` | Scale pin proportionally / adjust opacity smoothly |
| `⌘/Ctrl + Z` | Undo / Redo vector annotation layers |

---

## 🔒 Local-by-Design Privacy

FloatShot requires **no accounts** and collects **zero telemetry**:

- **Zero disk writes for Live Pins**: Live floating frames stream strictly in local memory unless you save a snapshot or start recording.
- **Offline OCR by default**: System Vision (macOS) and WinRT (Windows) OCR run entirely offline.
- **Bring your own AI endpoint**: Only when you explicitly trigger **AI Vision** or **In-Image Translate** does FloatShot send that single cropped image directly to the OpenAI-compatible endpoint you configured; your `Base URL` and `API Key` stay strictly on your local drive.

---

## 🏗️ Architecture & Local Development

Enforced by `scripts/architecture.test.mjs`, the Rust workspace separates shell windows from core workflows and lower-level platform crates:

```text
src-tauri (windows, tray, global hotkeys, IPC adapters)
        │
   shotlet-core (capture, history, scroll, record, pin state & workflows)
        ├── shotlet-media ── shotlet-capture ── shotlet-types
        │       ├── shotlet-image               shotlet-platform
        │       └── shotlet-platform
        ├── shotlet-store ── shotlet-types + shotlet-platform
        └── shotlet-platform
```

See [crates/ARCHITECTURE.md](crates/ARCHITECTURE.md) for detailed module boundaries.

### Prerequisites & Commands

Requires **Node.js 22+**, **Rust 1.77+**, and **WebView2** on Windows.

```bash
# 1. Install frontend dependencies
npm install

# 2. Run TypeScript unit tests + architecture & version guards
npm test

# 3. Run all Rust workspace unit tests
cargo test --workspace

# 4. Launch desktop dev mode
# macOS (sets up local self-signed dev cert to keep Accessibility/Screen Recording grants across rebuilds)
npm run setup:mac-cert
npm run dev:mac

# Windows
npm run tauri dev

# 5. Promotional website preview & static build (website/ → dist-site/)
npm run site:dev
npm run site:build
```

### Storage Locations
- Settings: `<AppDataDir>/settings.json`
- History & non-destructive layer documents: `<AppDataDir>/history/`
- Recordings: `<VideosDir>/Shotlet/`

---

## 📄 License (No Commercial Sale)

This project is source-available under [**Apache License 2.0 with Commons Clause v1.0**](./LICENSE):

- **Allowed**: Everyday free use, studying the source code, compiling personal modifications locally, and submitting Issues or Pull Requests to this repository.
- **Strictly Prohibited**: Without prior written permission from the copyright holder (`licc168`), you may **not** sell, resell, commercially redistribute, bundle into a paid product, offer paid support/hosting derived from this Software, or **rebrand/republish it to the Mac App Store, Microsoft Store, or third-party marketplaces for profit**. The `FloatShot` / `浮影` name and logos remain reserved.
