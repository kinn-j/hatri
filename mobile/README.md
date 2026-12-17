# Hatri iOS and Android launch

The installable PWA is not an App Store or Play Store binary. Preserve one
catalogue, one Cloudflare Workers/D1/R2 backend and Firebase Authentication.
Use a locally bundled native web layer with real native integrations rather
than a remote-URL-only wrapper. Do not alter the production web origin rules
or enable legacy fallback for native writes just to make a wrapper load.

## Launch gates (17 December 2026)

| Gate | Current evidence / acceptance |
| --- | --- |
| Public privacy and support | This change supplies the bilingual public policy, contact and independent email deletion-request route; verify the deployed URLs, test the mailbox and review all statements against the actual production SDKs, data handling and retention. |
| Store accounts | Owner must enroll in both programs, complete identity verification and accept agreements. Set up individual or organization publishing as appropriate. |
| End-to-end deletion | Existing D1 erasure is release-gated. Verify every account-linked record including Explore and comments, Firebase identity, activity, local journals and R2 cleanup; handle Apple credential revocation if Apple login is enabled. Follow the existing fresh-launch cutover runbook. Do not enable it until staging evidence and legacy retirement are verified. For email requests verify ownership, communicate a completion timeframe, process via the verified deletion path and confirm completion, including applicable retention. Never request a password or publish account identifiers. |
| Community compliance | Explore and comments support reporting and owner removal; public community standards are provided in the policy. Add and enforce acceptance before participation, blocking, objectionable-content filtering, a moderation queue and timely operator handling. Test both photo and comment surfaces and protect all public data and reports. |
| Mobile binaries | The existing Capacitor config and platform templates are not generated projects. Pin a supported compatible Capacitor toolchain and lockfile; generate actual projects. Build with Xcode 26 or later and the iOS 26 SDK, and Android target API 36 or later. Android release must be an upload-signed AAB; iOS must be a distribution-signed archive. |
| Native auth and data | Google and Apple login currently use web popups; those are not a verified native authentication flow. Integrate supported native OAuth and Firebase credential exchange; use strict per-platform allowlisted origins, authenticated APIs, production release flags and secure token handling. Verify pantry/saved state across web and both installed platforms. |
| Native experience | Bundle the app, validate native back navigation, safe areas, keyboard, accessibility and permission denials; use platform photo selection and sharing, minimize permissions, and verify local/offline feature value. Do not ship the legacy camera/microphone permissions automatically. Review actual SDK privacy manifests and required-reason APIs; existing templates are not proof of compliance. |
| Store listings | Prepare app icons, actual device screenshots, description, support and privacy URLs, rating, target audience, data safety/App Privacy disclosures and reviewer access. Submit free initial release unless owner chooses monetization later; disclose SDKs and all collected/shared data accurately. |
| Testing | Existing Chromium/WebKit/Firebase and deployment gates remain mandatory. Add signed-device tests, Android internal/closed track and iOS TestFlight; verify purchase-free guest flows, login, sync, camera/gallery denial, comments, reports, blocking and deletion. For a new personal Google Play account, 12 testers must remain opted in for 14 consecutive days before applying for production access. |
| Submission | Only upload production-signed builds after all gates pass. Store review and production approval are external decisions. Keep signing keys and private credentials out of GitHub. |

## Store URLs after the web release is verified

- Privacy and support: https://kinn-j.github.io/hatri/privacy.html
- Account deletion request: https://kinn-j.github.io/hatri/privacy.html#delete-account
- Community standards: https://kinn-j.github.io/hatri/privacy.html#community

The owner-approved support mailbox must be monitored and tested before any
store submission. A public email request path does not satisfy the separate
in-app permanent-deletion and backend cleanup requirements by itself.

## Authoritative submission references

- [Apple App Review Guidelines](https://developer.apple.com/app-store/review/guidelines/)
- [Apple SDK requirements](https://developer.apple.com/support/upcoming-requirements/)
- [Google Play target API levels](https://support.google.com/googleplay/android-developer/answer/11926878)
- [Google Play account deletion](https://support.google.com/googleplay/android-developer/answer/13327111)
- [Google Play new personal developer testing](https://support.google.com/googleplay/android-developer/answer/14151465)
- [Production cutover runbook](../docs/FRESH_LAUNCH_CUTOVER.md)
