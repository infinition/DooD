#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/.."
install=false
dmg=false
for opt in "$@"; do
 case "$opt" in
  --install) install=true ;;
  --dmg) dmg=true ;;
  *) exit 2 ;;
 esac
done
mkdir -p dist
swift scripts/generate_icon.swift
cargo build --release --locked --manifest-path engine/Cargo.toml
swift build -c release
app=dist/Dood.app
rm -rf "$app"
mkdir -p "$app/Contents/"{MacOS,Resources}
cp "$(swift build -c release --show-bin-path)/Dood" "$app/Contents/MacOS/"
cp engine/target/release/dood-engine "$app/Contents/MacOS/"
codesign --force --sign - --identifier com.infinition.Dood.engine "$app/Contents/MacOS/dood-engine"
iconutil -c icns dist/Dood.iconset -o "$app/Contents/Resources/Dood.icns"
cp dist/menubar-icon.png dist/menubar-icon@2x.png "$app/Contents/Resources/"
ditto Web "$app/Contents/Resources/Web"
for lang in en fr; do
  mkdir -p "$app/Contents/Resources/$lang.lproj"
  cp "locales/$lang.lproj/InfoPlist.strings" "$app/Contents/Resources/$lang.lproj/"
done
if [ -d extension-chrome ]; then
 ditto extension-chrome "$app/Contents/Resources/extension-chrome"
fi
cat > "$app/Contents/Info.plist" <<PLIST
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
<key>CFBundleName</key><string>Dood</string>
<key>CFBundleDisplayName</key><string>Dood</string>
<key>CFBundleIdentifier</key><string>com.infinition.Dood</string>
<key>CFBundleExecutable</key><string>Dood</string>
<key>CFBundleIconFile</key><string>Dood.icns</string>
<key>CFBundleVersion</key><string>15</string>
<key>CFBundleShortVersionString</key><string>0.3.6</string>
<key>CFBundlePackageType</key><string>APPL</string>
<key>CFBundleDevelopmentRegion</key><string>fr</string>
<key>CFBundleLocalizations</key><array><string>fr</string><string>en</string></array>
<key>LSMinimumSystemVersion</key><string>13.0</string>
<key>LSApplicationCategoryType</key><string>public.app-category.entertainment</string>
<key>NSHighResolutionCapable</key><true/>
<key>NSPrincipalClass</key><string>NSApplication</string>
<key>NSHumanReadableCopyright</key><string>Copyright (c) 2026 infinition</string>
<key>NSMicrophoneUsageDescription</key><string>Dictate a draft locally on this Mac.</string>
<key>NSSpeechRecognitionUsageDescription</key><string>Turn speech into editable text on this Mac.</string>
<key>NSCalendarsUsageDescription</key><string>Dood accesses Calendar only when you enable the Mac &amp; Apps pack and ask a Dood to read or create events.</string>
<key>NSCalendarsFullAccessUsageDescription</key><string>Dood accesses Calendar only when you enable the Mac &amp; Apps pack and ask a Dood to read or create events.</string>
<key>NSRemindersUsageDescription</key><string>Dood accesses Reminders only when you enable the Mac &amp; Apps pack and ask a Dood to list, add, or complete reminders.</string>
<key>NSRemindersFullAccessUsageDescription</key><string>Dood accesses Reminders only when you enable the Mac &amp; Apps pack and ask a Dood to list, add, or complete reminders.</string>
<key>NSAppleEventsUsageDescription</key><string>Dood automates macOS apps (Messages, Mail, Notes, Calendar, Shortcuts) only when you enable the Mac &amp; Apps pack and approve the action.</string>
<key>NSAppTransportSecurity</key><dict><key>NSAllowsArbitraryLoads</key><true/></dict>
</dict></plist>
PLIST
codesign --force --sign - --identifier com.infinition.Dood "$app"
codesign --verify --strict "$app"
if $install; then
 rm -rf /Applications/Dood.app
 ditto "$app" /Applications/Dood.app
fi
if $dmg; then
 stage=$(mktemp -d)
 trap 'rm -rf "$stage"' EXIT
 ditto "$app" "$stage/Dood.app"
 ln -s /Applications "$stage/Applications"
 hdiutil create -ov -volname Dood -srcfolder "$stage" -format UDZO dist/Dood.dmg
 ditto -c -k --keepParent "$app" dist/Dood.zip
 if [ -d extension-chrome ]; then
  ditto -c -k --keepParent extension-chrome dist/dood-extension-chrome.zip
 fi
 (cd dist && shasum -a 256 Dood.{dmg,zip} $( [ -f dood-extension-chrome.zip ] && echo dood-extension-chrome.zip ) > checksums-sha256.txt)
fi
