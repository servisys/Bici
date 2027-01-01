#!/bin/bash
# Archivia, firma ed esporta l'app iPhone sul Mac di build. Si lancia dalla cartella del clone:
#   bash app/ios-mac.sh            compila e controlla, non carica
#   bash app/ios-mac.sh --carica   carica anche su TestFlight (solo col sì di Matteo)
# Le chiavi stanno fuori dal repo, in ~/dev-machine/chiavi/xplore-ios.env
set -euo pipefail
cd "$(dirname "$0")"
source "$HOME/dev-machine/chiavi/xplore-ios.env"
LAVORO="$HOME/dev-machine/cache/xplore-ios"
BUILD="${XPLORE_BUILD:-$(date +%Y%m%d%H%M)}"
rm -rf "$LAVORO" && mkdir -p "$LAVORO"
/opt/homebrew/bin/mise exec -- npm ci --no-audit --no-fund
/opt/homebrew/bin/mise exec -- npx cap sync ios

FIRMA=(-allowProvisioningUpdates -authenticationKeyPath "$APP_ASC_KEY_FILE"
  -authenticationKeyID "$APP_ASC_KEY_ID" -authenticationKeyIssuerID "$APP_ASC_ISSUER_ID")

# L'archivio si fa senza firma: sul Mac i portachiavi sono di altri progetti. Firma l'esportazione,
# col certificato di distribuzione in cloud di Apple (serve una chiave API con ruolo Admin).
xcodebuild archive -project ios/App/App.xcodeproj -scheme App -configuration Release \
  -destination 'generic/platform=iOS' -archivePath "$LAVORO/App.xcarchive" \
  CODE_SIGN_STYLE=Automatic DEVELOPMENT_TEAM="$APP_IOS_TEAM_ID" CURRENT_PROJECT_VERSION="$BUILD" \
  CODE_SIGNING_ALLOWED=NO CODE_SIGNING_REQUIRED=NO "${FIRMA[@]}"

cat > "$LAVORO/ExportOptions.plist" <<PLIST
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
  <key>method</key><string>app-store-connect</string>
  <key>teamID</key><string>$APP_IOS_TEAM_ID</string>
  <key>signingStyle</key><string>automatic</string>
  <key>destination</key><string>export</string>
  <key>uploadSymbols</key><true/>
  <key>manageAppVersionAndBuildNumber</key><false/>
</dict></plist>
PLIST
xcodebuild -exportArchive -archivePath "$LAVORO/App.xcarchive" -exportPath "$LAVORO/ipa" \
  -exportOptionsPlist "$LAVORO/ExportOptions.plist" "${FIRMA[@]}"

IPA=$(ls "$LAVORO"/ipa/*.ipa)
mkdir "$LAVORO/controllo" && unzip -q "$IPA" -d "$LAVORO/controllo"
FIRMATO=$(codesign -dvv "$LAVORO"/controllo/Payload/*.app 2>&1 | grep '^Authority=' | head -1)
echo "$FIRMATO"
case "$FIRMATO" in
  "Authority=Apple Distribution"*) ;;
  *) echo "La firma non è Apple Distribution: non si carica." >&2; exit 1 ;;
esac
echo "IPA pronta: $IPA (build $BUILD)"

if [ "${1:-}" = "--carica" ]; then
  API_PRIVATE_KEYS_DIR="$(dirname "$APP_ASC_KEY_FILE")" xcrun altool --upload-app --type ios \
    --file "$IPA" --apiKey "$APP_ASC_KEY_ID" --apiIssuer "$APP_ASC_ISSUER_ID"
  echo "Caricata: build $BUILD"
fi
