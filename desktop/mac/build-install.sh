#!/usr/bin/env bash
set -euo pipefail
ROOT="$(cd "$(dirname "$0")" && pwd)"
BUILD="$(mktemp -d /tmp/aura-sklad-XXXX)"
trap 'rm -rf "$BUILD"' EXIT

swiftc -O -o "$BUILD/AuraSklad" \
  -sdk "$(xcrun --show-sdk-path)" \
  -framework AppKit -framework WebKit \
  "$ROOT/src/main.swift"

ICONSET="$BUILD/AppIcon.iconset"
mkdir -p "$ICONSET"
SRC="$ROOT/icon-512.png"
if [[ -f "$ROOT/AppIcon.icns" ]]; then
  ICNS="$ROOT/AppIcon.icns"
else
  sips -z 1024 1024 "$SRC" --out "$BUILD/icon_1024.png" >/dev/null
  for pair in "16:icon_16x16.png" "32:icon_16x16@2x.png" "32:icon_32x32.png" "64:icon_32x32@2x.png" "128:icon_128x128.png" "256:icon_128x128@2x.png" "256:icon_256x256.png" "512:icon_256x256@2x.png" "512:icon_512x512.png" "1024:icon_512x512@2x.png"; do
    size="${pair%%:*}"; name="${pair#*:}"
    sips -z "$size" "$size" "$BUILD/icon_1024.png" --out "$ICONSET/$name" >/dev/null
  done
  iconutil -c icns "$ICONSET" -o "$BUILD/AppIcon.icns"
  ICNS="$BUILD/AppIcon.icns"
fi

DEST="${1:-$HOME/Applications/Аура · Склад.app}"
rm -rf "$DEST"
mkdir -p "$DEST/Contents/MacOS" "$DEST/Contents/Resources"
cp "$BUILD/AuraSklad" "$DEST/Contents/MacOS/AuraSklad"
cp "$ICNS" "$DEST/Contents/Resources/AppIcon.icns"
cat > "$DEST/Contents/Info.plist" <<'PLIST'
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>CFBundleDevelopmentRegion</key><string>ru</string>
  <key>CFBundleDisplayName</key><string>Аура · Склад</string>
  <key>CFBundleExecutable</key><string>AuraSklad</string>
  <key>CFBundleIconFile</key><string>AppIcon</string>
  <key>CFBundleIdentifier</key><string>su.hpaura.sklad</string>
  <key>CFBundleInfoDictionaryVersion</key><string>6.0</string>
  <key>CFBundleName</key><string>Аура · Склад</string>
  <key>CFBundlePackageType</key><string>APPL</string>
  <key>CFBundleShortVersionString</key><string>1.0.0</string>
  <key>CFBundleVersion</key><string>1</string>
  <key>LSMinimumSystemVersion</key><string>13.0</string>
  <key>NSHighResolutionCapable</key><true/>
</dict>
</plist>
PLIST
echo -n 'APPL????' > "$DEST/Contents/PkgInfo"
chmod +x "$DEST/Contents/MacOS/AuraSklad"
xattr -cr "$DEST" || true
codesign --force --deep --sign - "$DEST" || true
/System/Library/Frameworks/CoreServices.framework/Frameworks/LaunchServices.framework/Support/lsregister -f "$DEST" || true
echo "Installed: $DEST"
open "$DEST"
