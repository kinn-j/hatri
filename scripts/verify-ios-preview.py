"""Verify the actual unsigned iOS app, not just the source project."""
import json
import plistlib
import sys
from pathlib import Path


def require(condition, message):
    if not condition:
        raise SystemExit(message)


def verify(app, staged, platform, manifest, candidate=False):
    info = plistlib.loads((app / "Info.plist").read_bytes())
    require(info.get("CFBundleIdentifier") == "app.hatri.mobile", "Unexpected bundle ID")
    require(info.get("CFBundleDisplayName") == "Hatri", "Unexpected launcher name")
    require(platform in info.get("CFBundleSupportedPlatforms", []), "Unexpected build platform")
    sdk = info.get("DTSDKName", "")
    prefix = "iphoneos" if platform == "iPhoneOS" else "iphonesimulator"
    version = sdk.removeprefix(prefix).split(".")[0]
    require(sdk.startswith(prefix) and version.isdigit() and int(version) >= 26,
            "Expected iOS 26 or later SDK: " + sdk)
    require("NSMicrophoneUsageDescription" not in info, "Microphone permission not needed")
    for key in ("NSCameraUsageDescription", "NSPhotoLibraryUsageDescription"):
        require(bool(info.get(key)) == candidate, "Unexpected permission: " + key)
    require((app / "PrivacyInfo.xcprivacy").read_bytes() == manifest.read_bytes(),
            "Target privacy manifest missing or changed")
    config = json.loads((app / "capacitor.config.json").read_text())
    require(config.get("appId") == "app.hatri.mobile", "Wrong Capacitor bundle ID")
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
    require(('data-view="reels"' in html) == candidate, "Candidate navigation mismatch")
    if candidate:
        require('hidden style="display:none" type="button" data-view="reels"' in html,
                "Community navigation must start hidden")
    print(f"Verified {platform} preview: {len(expected_files)} packaged assets, SDK {sdk}")


if __name__ == "__main__":
    if len(sys.argv) not in (5, 6) or (len(sys.argv) == 6 and sys.argv[5] != "--candidate"):
        raise SystemExit("Usage: verify-ios-preview.py APP STAGED PLATFORM PRIVACY_MANIFEST")
    verify(Path(sys.argv[1]), Path(sys.argv[2]), sys.argv[3], Path(sys.argv[4]), len(sys.argv) == 6)
