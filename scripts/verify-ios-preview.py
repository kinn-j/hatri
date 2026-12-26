"""Verify the actual unsigned iOS app, not just the source project."""
import json
import os
import plistlib
import sys
from pathlib import Path


def require(condition, message):
    if not condition:
        raise SystemExit(message)


def verify(app, staged, platform, manifest, candidate=False, rehearsal=False):
    bundle_id = "app.hatri.mobile" + (".rehearsal" if rehearsal else "")
    info = plistlib.loads((app / "Info.plist").read_bytes())
    require(info.get("CFBundleIdentifier") == bundle_id, "Unexpected bundle ID")
    require(info.get("CFBundleDisplayName") == ("Hatri Rehearsal" if rehearsal else "Hatri"), "Unexpected launcher name")
    require(platform in info.get("CFBundleSupportedPlatforms", []), "Unexpected build platform")
    sdk = info.get("DTSDKName", "")
    prefix = "iphoneos" if platform == "iPhoneOS" else "iphonesimulator"
    version = sdk.removeprefix(prefix).split(".")[0]
    require(sdk.startswith(prefix) and version.isdigit() and int(version) >= 26,
            "Expected iOS 26 or later SDK: " + sdk)
    for key in ("NSCameraUsageDescription", "NSPhotoLibraryUsageDescription",
                "NSMicrophoneUsageDescription", "NSSpeechRecognitionUsageDescription"):
        require(bool(info.get(key)), "Missing shared feature usage description: " + key)
    require((app / "PrivacyInfo.xcprivacy").read_bytes() == manifest.read_bytes(),
            "Target privacy manifest missing or changed")
    config = json.loads((app / "capacitor.config.json").read_text())
    require(config.get("appId") == bundle_id, "Wrong Capacitor bundle ID")
    if rehearsal:
        require(config.get("server", {}).get("hostname") == "ios-rehearsal.hatri.app", "Wrong rehearsal origin")
    require("url" not in config.get("server", {}) and
            "allowNavigation" not in config.get("server", {}),
            "Remote web shell or navigation allowlist is not permitted")
    expected_files = [p for p in staged.rglob("*") if p.is_file()]
    require(bool(expected_files), "Missing staged web assets")
    require((staged / "index.html").is_file(), "Missing staged entry point")
    for source in expected_files:
        packaged = app / "public" / source.relative_to(staged)
        require(packaged.is_file() and packaged.read_bytes() == source.read_bytes(),
                "Missing or changed packaged asset: " + str(source.relative_to(staged)))
    html = (app / "public/index.html").read_text()
    require('name="hatri-native-app" content="1"' in html, "Not a native preview")
    require('name="hatri-account-deletion"' not in html, "Static erasure flag forbidden")
    require(('name="hatri-ios-candidate" content="1"' in html) == candidate,
            "Candidate marker mismatch")
    for tab in ("recipes", "reels", "order", "table"):
        require(f'data-view="{tab}"' in html, "Missing shared navigation: " + tab)
    bundle = (app / "public/auth.js").read_text()
    require(all(endpoint in bundle for endpoint in ("/community/explore", "/community/comments", "/launch/status")),
            "Missing shared community code")
    print(f"Verified {platform} preview: {len(expected_files)} packaged assets, SDK {sdk}")


def verify_signed_configuration(info, entitlements, team, client_id, version, build, rehearsal=False):
    require(info.get("CFBundleShortVersionString") == version, "Incorrect marketing version")
    require(info.get("CFBundleVersion") == build, "Incorrect build number")
    require(info.get("HatriAppleAuthEnabled") == "YES", "Native Apple authentication disabled")
    require(info.get("GIDClientID") == client_id, "Wrong native Google OAuth client")
    reverse = "com.googleusercontent.apps." + client_id.removesuffix(".apps.googleusercontent.com")
    schemes = [scheme for item in info.get("CFBundleURLTypes", [])
               for scheme in item.get("CFBundleURLSchemes", [])]
    require(schemes.count(reverse) == 1, "Missing or duplicate Google OAuth callback scheme")
    require(entitlements.get("application-identifier") == team + ".app.hatri.mobile" + (".rehearsal" if rehearsal else ""),
            "Incorrect signed application identifier")
    require(entitlements.get("com.apple.developer.team-identifier") == team,
            "Incorrect signing team entitlement")
    require(entitlements.get("com.apple.developer.applesignin") == ["Default"],
            "Missing Apple sign-in entitlement")
    require(entitlements.get("get-task-allow", False) is False, "Debug entitlement in release")


if __name__ == "__main__":
    args = sys.argv[1:]
    signed = len(args) == 7 and args[4:6] == ["--candidate", "--signed"]
    candidate = signed or (len(args) == 5 and args[4] == "--candidate")
    if not (signed or candidate or len(args) == 4):
        raise SystemExit("Usage: verify-ios-preview.py APP STAGED PLATFORM PRIVACY_MANIFEST [--candidate [--signed ENTITLEMENTS]]")
    app = Path(args[0])
    rehearsal = os.environ.get("HATRI_IOS_REHEARSAL") == "1"
    require(not rehearsal or signed, "Rehearsal package must be signed")
    verify(app, Path(args[1]), args[2], Path(args[3]), candidate, rehearsal)
    if signed:
        verify_signed_configuration(
            plistlib.loads((app / "Info.plist").read_bytes()),
            plistlib.loads(Path(args[6]).read_bytes()),
            os.environ["HATRI_IOS_TEAM"], os.environ["HATRI_GOOGLE_IOS_CLIENT_ID"],
            os.environ["HATRI_IOS_VERSION"], os.environ["HATRI_IOS_BUILD"], rehearsal)
        print("Verified signed candidate configuration")
