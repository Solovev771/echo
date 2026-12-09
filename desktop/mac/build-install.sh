#!/usr/bin/env bash
set -euo pipefail
ROOT="$(cd "$(dirname "$0")" && pwd)"
BUILD="$(mktemp -d /tmp/aura-sklad-XXXX)"
trap 'rm -rf "$BUILD"' EXIT

swiftc -O -o "$BUILD/AuraSklad" \
  -sdk "$(xcrun --show-sdk-path)" \
  -framework AppKit -framework WebKit \
  "$ROOT/src/main.swift"

ICNS="$ROOT/AppIcon.icns"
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
  <key>CFBundleShortVersionString</key><string>1.0.1</string>
  <key>CFBundleVersion</key><string>2</string>
  <key>LSMinimumSystemVersion</key><string>13.0</string>
  <key>NSHighResolutionCapable</key><true/>
  <key>NSPrincipalClass</key><string>NSApplication</string>
</dict>
</plist>
PLIST
echo -n 'APPL????' > "$DEST/Contents/PkgInfo"
chmod +x "$DEST/Contents/MacOS/AuraSklad"
xattr -cr "$DEST" || true
if [[ -f "$ROOT/entitlements.plist" ]]; then
  codesign --force --deep --sign - --entitlements "$ROOT/entitlements.plist" "$DEST" || true
else
  codesign --force --deep --sign - "$DEST" || true
fi
/System/Library/Frameworks/CoreServices.framework/Frameworks/LaunchServices.framework/Support/lsregister -f "$DEST" || true
echo "Installed: $DEST"
open "$DEST"
