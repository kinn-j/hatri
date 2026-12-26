#!/usr/bin/env bash
# Run only in the protected, manually dispatched macOS release job.
set -euo pipefail
umask 077
: "${RUNNER_TEMP:?}" "${HATRI_IOS_TEAM:?}" "${HATRI_GOOGLE_IOS_CLIENT_ID:?}" "${HATRI_IOS_CERTIFICATE:?}" "${HATRI_IOS_CERTIFICATE_PASSWORD:?}" "${HATRI_IOS_PROFILE:?}" "${HATRI_IOS_VERSION:?}" "${HATRI_IOS_BUILD:?}"
[[ "$HATRI_IOS_TEAM" =~ ^[A-Z0-9]{10}$ && "$HATRI_GOOGLE_IOS_CLIENT_ID" =~ ^[A-Za-z0-9_-]+\.apps\.googleusercontent\.com$ && "$HATRI_IOS_VERSION" =~ ^[0-9]+\.[0-9]+(\.[0-9]+)?$ && "$HATRI_IOS_BUILD" =~ ^[1-9][0-9]{0,8}$ ]]
work="$(mktemp -d "$RUNNER_TEMP/hatri-signing.XXXXXX")"
keychain="$work/hatri.keychain-db"
profile_dir="$HOME/Library/Developer/Xcode/UserData/Provisioning Profiles"
profile_installed=''
cleanup(){ security delete-keychain "$keychain" >/dev/null 2>&1 || true; if [[ -n "$profile_installed" ]]; then rm -f "$profile_installed"; fi; rm -rf "$work"; }
trap cleanup EXIT
printf %s "$HATRI_IOS_CERTIFICATE" | base64 -D > "$work/cert.p12"
printf %s "$HATRI_IOS_PROFILE" | base64 -D > "$work/profile.mobileprovision"
security cms -D -i "$work/profile.mobileprovision" > "$work/profile.plist"
export PROFILE_PLIST="$work/profile.plist" EXPORT_PLIST="$work/export.plist"
read -r uuid < <(python3 - <<'PY'
import datetime,os,plistlib
with open(os.environ['PROFILE_PLIST'],'rb') as f: p=plistlib.load(f)
team=os.environ['HATRI_IOS_TEAM']; ent=p['Entitlements']
rehearsal=os.environ.get('HATRI_IOS_REHEARSAL','0')
assert rehearsal in ('0','1')
assert rehearsal=='0' or os.environ.get('HATRI_IOS_INTERNAL')=='1'
bundle='app.hatri.mobile'+('.rehearsal' if rehearsal=='1' else '')
assert p['TeamIdentifier']==[team] and ent['application-identifier']==team+'.'+bundle
assert ent.get('com.apple.developer.applesignin')==['Default'] and ent.get('get-task-allow') is False
assert 'ProvisionedDevices' not in p and not p.get('ProvisionsAllDevices')
assert p['ExpirationDate']>datetime.datetime.now(datetime.timezone.utc).replace(tzinfo=None)
uuid=p['UUID']
with open(os.environ['EXPORT_PLIST'],'wb') as f:
 options={'method':'app-store-connect','signingStyle':'manual','teamID':team,'signingCertificate':'Apple Distribution','provisioningProfiles':{bundle:uuid},'manageAppVersionAndBuildNumber':False}
 internal=os.environ.get('HATRI_IOS_INTERNAL','0')
 assert internal in ('0','1')
 if internal=='1': options['testFlightInternalTestingOnly']=True
 plistlib.dump(options,f)
print(uuid)
PY
)
[[ "$uuid" =~ ^[0-9A-Fa-f-]{36}$ ]]
mkdir -p "$profile_dir"; profile_path="$profile_dir/$uuid.mobileprovision"
test ! -e "$profile_path"
cp "$work/profile.mobileprovision" "$profile_path"
profile_installed="$profile_path"
password="$(openssl rand -hex 32)"
security create-keychain -p "$password" "$keychain"
security set-keychain-settings -lut 3600 "$keychain"
security unlock-keychain -p "$password" "$keychain"
security import "$work/cert.p12" -k "$keychain" -P "$HATRI_IOS_CERTIFICATE_PASSWORD" -T /usr/bin/codesign
security set-key-partition-list -S apple-tool:,apple: -s -k "$password" "$keychain" >/dev/null
security list-keychains -d user -s "$keychain"
security find-identity -v -p codesigning "$keychain" | grep -q 'Apple Distribution'
reverse="com.googleusercontent.apps.${HATRI_GOOGLE_IOS_CLIENT_ID%.apps.googleusercontent.com}"
archive="$RUNNER_TEMP/hatri-ios.xcarchive"
xcodebuild -project ios/App/App.xcodeproj -scheme App -configuration Release -destination 'generic/platform=iOS' -archivePath "$archive"  HATRI_INFOPLIST_FILE=App/Info.Candidate.plist HATRI_SIGN_STYLE=Manual HATRI_SIGN_IDENTITY="Apple Distribution" HATRI_SIGN_TEAM="$HATRI_IOS_TEAM" HATRI_SIGN_PROFILE="$uuid" HATRI_SIGN_ENTITLEMENTS=App/Hatri.entitlements HATRI_APPLE_AUTH_ENABLED=YES HATRI_GOOGLE_IOS_CLIENT_ID="$HATRI_GOOGLE_IOS_CLIENT_ID" HATRI_GOOGLE_IOS_REVERSED_CLIENT_ID="$reverse" HATRI_MARKETING_VERSION="$HATRI_IOS_VERSION" HATRI_BUILD_VERSION="$HATRI_IOS_BUILD" archive
verify_signed_app(){
  local app="$1"
  codesign --verify --deep --strict "$app"
  codesign -d --entitlements :- "$app" > "$work/signed-entitlements.plist" 2>/dev/null
  python3 scripts/verify-ios-preview.py "$app" .native-dist iPhoneOS ios/App/App/PrivacyInfo.xcprivacy --candidate --signed "$work/signed-entitlements.plist"
}
verify_signed_app "$archive/Products/Applications/App.app"
xcodebuild -exportArchive -archivePath "$archive" -exportPath "$RUNNER_TEMP/hatri-ios-export" -exportOptionsPlist "$work/export.plist"
# Export may re-sign or alter the bundle. Verify what will actually be uploaded.
ipa=("$RUNNER_TEMP"/hatri-ios-export/*.ipa)
test "${#ipa[@]}" -eq 1
test -f "${ipa[0]}"
ditto -x -k "${ipa[0]}" "$work/exported"
apps=("$work"/exported/Payload/*.app)
test "${#apps[@]}" -eq 1
test -d "${apps[0]}"
verify_signed_app "${apps[0]}"
