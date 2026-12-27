#!/usr/bin/env python3
"""Validate a decoded App Store profile and write Xcode export options."""
import datetime
import os
import plistlib
import re
import sys


def require(condition, message):
    if not condition:
        raise SystemExit("iOS signing profile: " + message)


def main(profile_path, export_path):
    team = os.environ.get("HATRI_IOS_TEAM", "")
    rehearsal = os.environ.get("HATRI_IOS_REHEARSAL", "0")
    internal = os.environ.get("HATRI_IOS_INTERNAL", "0")
    require(re.fullmatch(r"[A-Z0-9]{10}", team), "invalid team")
    require(rehearsal in ("0", "1") and internal in ("0", "1"), "invalid release mode")
    require(rehearsal == "0" or internal == "1", "rehearsal requires internal-only export")
    bundle = "app.hatri.mobile" + (".rehearsal" if rehearsal == "1" else "")
    try:
        with open(profile_path, "rb") as source:
            profile = plistlib.load(source)
    except (OSError, ValueError, TypeError, plistlib.InvalidFileException):
        raise SystemExit("iOS signing profile: cannot read decoded profile") from None
    require(isinstance(profile, dict), "invalid profile")
    ent = profile.get("Entitlements")
    require(isinstance(ent, dict), "missing entitlements")
    require(profile.get("TeamIdentifier") == [team] and
            ent.get("application-identifier") == team + "." + bundle,
            "team or app identifier does not match the selected release mode")
    require(ent.get("com.apple.developer.applesignin") == ["Default"] and
            ent.get("get-task-allow") is False,
            "missing Apple sign-in or non-distribution entitlement")
    require("ProvisionedDevices" not in profile and not profile.get("ProvisionsAllDevices"),
            "not an App Store distribution profile")
    expires = profile.get("ExpirationDate")
    require(isinstance(expires, datetime.datetime) and
            expires > datetime.datetime.now(datetime.timezone.utc).replace(tzinfo=None),
            "profile expired or missing expiration date")
    uuid = profile.get("UUID")
    require(isinstance(uuid, str) and
            re.fullmatch(r"[0-9A-Fa-f]{8}(?:-[0-9A-Fa-f]{4}){3}-[0-9A-Fa-f]{12}", uuid),
            "missing or invalid profile UUID")
    options = {"method": "app-store-connect", "signingStyle": "manual",
               "teamID": team, "signingCertificate": "Apple Distribution",
               "provisioningProfiles": {bundle: uuid},
               "manageAppVersionAndBuildNumber": False}
    if internal == "1":
        options["testFlightInternalTestingOnly"] = True
    with open(export_path, "wb") as destination:
        plistlib.dump(options, destination)
    print(uuid)


if __name__ == "__main__":
    if len(sys.argv) != 3:
        raise SystemExit("Usage: prepare-ios-signing.py PROFILE_PLIST EXPORT_PLIST")
    main(*sys.argv[1:])
