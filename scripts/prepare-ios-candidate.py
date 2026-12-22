"""Prepare the candidate Info.plist; all packages retain the shared feature declarations."""
import plistlib
from pathlib import Path

root = Path(__file__).resolve().parents[1]
app = root / "ios/App/App"
info = plistlib.loads((app / "Info.plist").read_bytes())
info["NSCameraUsageDescription"] = "Take a food photo to share in Hatri Explore."
info["NSPhotoLibraryUsageDescription"] = "Choose a food photo to share in Hatri Explore."
with (app / "Info.Candidate.plist").open("wb") as output:
    plistlib.dump(info, output)
