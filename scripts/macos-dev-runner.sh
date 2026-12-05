#!/usr/bin/env bash
set -euo pipefail

if [ "$#" -lt 1 ]; then
  echo "Usage: $0 <binary_path> [args...]" >&2
  exit 1
fi

if [ "$(basename "$1")" != "shotlet" ]; then
  exec "$@"
fi

REPO_ROOT="$(cd "$(dirname "$0")/.." && pwd)"
BIN_PATH="$1"
shift

APP_DIR="$(dirname "$BIN_PATH")/Shotlet.app"
IDENTITY="${SHOTLET_SIGN_IDENTITY:-Shotlet Dev}"

VERSION="$(node -e '
  const fs = require("fs");
  try {
    const conf = JSON.parse(fs.readFileSync(process.argv[1], "utf8"));
    process.stdout.write(conf.version || "0.1.0");
  } catch {
    process.stdout.write("0.1.0");
  }
' "$REPO_ROOT/src-tauri/tauri.conf.json")"

mkdir -p "$APP_DIR/Contents/MacOS" "$APP_DIR/Contents/Resources"
cp -f "$BIN_PATH" "$APP_DIR/Contents/MacOS/shotlet"
chmod +x "$APP_DIR/Contents/MacOS/shotlet"

if [ -f "$REPO_ROOT/src-tauri/icons/icon.icns" ]; then
  cp -f "$REPO_ROOT/src-tauri/icons/icon.icns" "$APP_DIR/Contents/Resources/icon.icns"
fi

cat > "$APP_DIR/Contents/Info.plist" <<EOF
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>CFBundleIdentifier</key>
  <string>com.shotlet.app</string>
  <key>CFBundleName</key>
  <string>Shotlet</string>
  <key>CFBundleDisplayName</key>
  <string>FloatShot</string>
  <key>CFBundleExecutable</key>
  <string>shotlet</string>
  <key>CFBundleIconFile</key>
  <string>icon.icns</string>
  <key>CFBundlePackageType</key>
  <string>APPL</string>
  <key>CFBundleInfoDictionaryVersion</key>
  <string>6.0</string>
  <key>CFBundleShortVersionString</key>
  <string>$VERSION</string>
  <key>CFBundleVersion</key>
  <string>$VERSION</string>
  <key>NSHighResolutionCapable</key>
  <true/>
  <key>NSScreenCaptureUsageDescription</key>
  <string>FloatShot 需要录屏权限来截取屏幕内容。</string>
  <key>NSMicrophoneUsageDescription</key>
  <string>FloatShot 需要麦克风权限来录制您的声音。</string>
  <key>NSAudioCaptureUsageDescription</key>
  <string>FloatShot 需要系统录音权限来录制播放中的声音。</string>
</dict>
</plist>
EOF

if security find-identity -v -p codesigning | grep -Fq "\"$IDENTITY\""; then
  codesign --force --deep --sign "$IDENTITY" --identifier "com.shotlet.app" "$APP_DIR"
else
  echo "Warning: signing identity \"$IDENTITY\" not found. Run 'npm run setup:mac-cert' first so macOS remembers permissions across rebuilds." >&2
fi

exec "$APP_DIR/Contents/MacOS/shotlet" "$@"
