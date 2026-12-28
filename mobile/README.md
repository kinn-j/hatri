# Hatri iOS and Android launch

The installable PWA is not an App Store or Play Store binary. Preserve one
catalogue, one Cloudflare Workers/D1/R2 backend and Firebase Authentication.
Use a locally bundled native web layer with real native integrations rather
than a remote-URL-only wrapper. Preserve production web origin rules; Android uses a separate, disabled-by-default exact origin, never localhost or legacy fallback.

## Launch gates (17 December 2026)

| Gate | Current evidence / acceptance |
| --- | --- |
| Public privacy and support | This change supplies the bilingual public policy, contact and independent email deletion-request route; verify the deployed URLs, test the mailbox and review all statements against the actual production SDKs, data handling and retention. |
| Store accounts | Owner must enroll in both programs, complete identity verification and accept agreements. Set up individual or organization publishing as appropriate. |
| End-to-end deletion | Existing D1 erasure is release-gated. Verify every account-linked record including Explore and comments, Firebase identity, activity, local journals and R2 cleanup; handle Apple credential revocation if Apple login is enabled. Follow the existing fresh-launch cutover runbook. Do not enable it until staging evidence and legacy retirement are verified. For email requests verify ownership, communicate a completion timeframe, process via the verified deletion path and confirm completion, including applicable retention. Never request a password or publish account identifiers. |
| Community compliance | Explore and comments support reporting and owner removal; public community standards are provided in the policy. The Admin Studio now includes an owner-only reported-content queue and permanent removal (including existing R2 cleanup). Both native origins require their respective community enablement flag plus reviewed publication, blocking, verified erasure and retired legacy storage. Do not enable the flags until terms acceptance, user blocking, objectionable-content review and timely operator handling are tested. Test both photo and comment surfaces and protect all public data and reports. |
| Mobile binaries | The repository includes generated Android and iOS projects with the exact Capacitor 8 toolchain locked in npm. The separate Native preview builds workflow compiles an Android debug APK, unsigned Android AAB and unsigned iOS Simulator build. These are development-only until native sign-in, data access, device testing, and all remaining launch gates pass. Build with Xcode 26 or later and the iOS 26 SDK, and Android target API 36 or later. Android release must be an upload-signed AAB; iOS must be a distribution-signed archive. |
| Native auth and data | Android implements Credential Manager and direct Firebase credential exchange; its exact origin is operator-gated. The preview has no Android Firebase config; iOS implements native Google and Apple credential exchange; both remain disabled until configured and the exact-origin backend release gate passes. Verify real-device authentication and cross-platform pantry/saved state before release. |
| Native experience | Bundle the app, validate native back navigation, safe areas, keyboard, accessibility and permission denials; use platform photo selection and sharing, minimize permissions, and verify local/offline feature value. Do not ship the legacy camera/microphone permissions automatically. Review actual SDK privacy manifests and required-reason APIs; existing templates are not proof of compliance. |
| Store listings | Prepare app icons, actual device screenshots, description, support and privacy URLs, rating, target audience, data safety/App Privacy disclosures and reviewer access. Submit free initial release unless owner chooses monetization later; disclose SDKs and all collected/shared data accurately. |
| Testing | Existing Chromium/WebKit/Firebase and deployment gates remain mandatory. Add signed-device tests, Android internal/closed track and iOS TestFlight; verify purchase-free guest flows, login, sync, camera/gallery denial, comments, reports, blocking and deletion. For a new personal Google Play account, 12 testers must remain opted in for 14 consecutive days before applying for production access. |
| Submission | Only upload production-signed builds after all gates pass. Store review and production approval are external decisions. Keep signing keys and private credentials out of GitHub. |

## Build the development preview

Use Node 22+, then `npm ci` and `npm run mobile:sync`.
The build stages the existing Hatri catalogue/UI locally in `.native-dist`,
uses Cloudflare release flags and R2 images, and explicitly does not enable
erasure or legacy fallback. The native app has no remote server URL. Both native previews include all four tabs, Explore, comments, profile actions and the shared cooking experience. Explore/comment requests require verified exact-origin live admission; until then the visible screens show a retry state, without silently removing features. The iOS-only Apple provider is the sole sign-in exception.
Run `npx cap open android` in Android Studio or `npx cap open ios` on a Mac.
The Native preview builds workflow compiles both projects without store
credentials; a manual run can select Android, iOS or both (Android by default).
Android compiles a debug APK and an unsigned AAB, verifies the package ID,
target SDK and exact bundled Hatri assets, and provides both as short-lived
artifacts on PR and manual builds. The AAB is for package inspection only and must not be uploaded
to Play Console. It does not deploy the website or the backend.

These are **not store-ready builds**. Native Android login fails closed without the Firebase app configuration and enabled Worker origin; use guest UI for ordinary preview testing.
The Android icon and splash use the approved purple Hatri store artwork. Actual device screenshot and store review are still required. No broad storage or Android camera permissions are added. Voice search uses native on-device recognition with explicit microphone consent and a typing fallback. See [Play Store listing working copy](android/PLAY_STORE_LISTING.md).

## Android operator configuration (not a Play upload)

1. Register `app.hatri.mobile` in existing Firebase project `hatri-5b44d`. Add SHA-1 and SHA-256 for the test/build signing certificate and later the Play app-signing certificate. Download that app's current `google-services.json` to `android/app/` (ignored by Git).
2. Reserve the owned `android.hatri.app` hostname exclusively for the bundled app origin; do not host public scripts there. The Worker accepts it only when `ANDROID_NATIVE_ENABLED=1` is explicitly configured by the operator. Deploy and verify the reviewed Worker using existing bindings; never relax token checks or enable localhost/wildcards. Verify guest catalogue, sign-in, sign-out, private pantry, saved recipes and activity. Android sign-in and the in-app deletion control require the exact native-origin live readiness response to confirm kitchen, erasure and legacy retirement; the packaged shell does not embed an erasure flag. Test native Google reauthentication and confirmed deletion with disposable accounts after legacy retirement, including signed-out and restored sessions. Do not enable a readiness flag merely to make the sign-in button work.
3. For an upload-signed **internal test** candidate, keep the upload key outside the repository and set `HATRI_ANDROID_KEYSTORE`, `HATRI_ANDROID_STORE_PASSWORD`, `HATRI_ANDROID_KEY_ALIAS`, and `HATRI_ANDROID_KEY_PASSWORD` securely in the local environment. Run `npm run mobile:sync` then from `android/` use `./gradlew :app:bundleRelease -PhatriUploadSigning=true -PhatriVersionCode=2 -PhatriVersionName=1.0.1`. Use a strictly increasing code for every Play upload. The default preview workflow remains unsigned; do not add signing credentials to it. Verify with `jarsigner -verify` and compare the certificate fingerprint; test on a real device. Signing alone does not authorize submission.
4. Apply and verify migrations 0016/0017 and the existing Explore schema, review existing community content, and verify both comment/photo moderation and terms acceptance. Enable `ANDROID_NATIVE_COMMUNITY_ENABLED=1` only after `PRODUCTION_COMMUNITY_BLOCKING`, `PRODUCTION_COMMUNITY_REVIEW`, erasure and legacy retirement are verified; the exact-origin launch status must return `enabled.androidCommunity: true`. Account deletion, community review/blocking and signed-device acceptance remain launch blockers. Do not submit a signed preview to production or enable erasure based on a static build.

## iOS operator configuration (not a store upload)

1. Enroll in the Apple Developer Program. In India use the Apple Developer
   app on a supported Apple device. Confirm the legal seller name; an
   individual membership does not display a separate company name.
2. In Certificates, Identifiers & Profiles register the existing bundle ID
   `app.hatri.mobile` on the owner's team and enable Sign in with Apple for
   the future authenticated build. Register the corresponding iOS app in
   the existing Firebase project. Configure native Apple credentials and
   Google OAuth for that bundle; do not use the embedded web popup. Apple
   login needs a secure nonce and provider credential exchange, with account
   link/reauthentication and token revocation for deletion. Keep private
   keys out of the repository and use the same Firebase project.
3. Configure the signed iOS target's build settings: HATRI_APPLE_AUTH_ENABLED=YES,
   HATRI_GOOGLE_IOS_CLIENT_ID and HATRI_GOOGLE_IOS_REVERSED_CLIENT_ID from the registered
   iOS OAuth client, and HATRI_SIGN_ENTITLEMENTS=App/Hatri.entitlements. Enable
   Sign in with Apple on the bundle identifier and in Firebase. Store APPLE_PRIVATE_KEY,
   APPLE_KEY_ID, APPLE_TEAM_ID and APPLE_CLIENT_ID (app.hatri.mobile) in the
   Worker environment; never commit signing or Apple private keys. Use the isolated
   rehearsal workflow below for destructive testing, not the shared Firebase
   staging preview. Verify both logins, pantry and saved state across devices,
   fresh reauthentication, Apple revocation and deletion. Enable the production
   native origin flags only after signed-device acceptance and verified production
   legacy retirement, erasure and moderation readiness. No null or wildcard
   origin or legacy fallback. Both native packages bundle Explore and comments; iOS API access requires migration 0016/0017, moderation operator
   acceptance, erasure readiness, and all of IOS_NATIVE_COMMUNITY_ENABLED,
   PRODUCTION_COMMUNITY_BLOCKING and PRODUCTION_COMMUNITY_REVIEW are 1.
   Do not enable the global review flag until existing content is reviewed.
   Admin Studio must have the verified existing private COMMUNITY_MEDIA binding.
   The review queue includes new and existing comments and photos; edits invalidate
   approvals. Review all pending content regularly and respond promptly to reports;
   the owner must operate the queue (there is no automated image classifier).
   Native users must accept the versioned community rules before posting.
   Migration 0017 also records a short-lived Apple revocation receipt for deletion.
4. On a Mac with Xcode 26 or later, build with `npm ci`, `npm run mobile:build -- --ios-candidate`,
   `python3 scripts/prepare-ios-candidate.py`, `npx --no-install cap sync ios` and open `ios/App/App.xcodeproj`. Select the
   enrolled team, automatic signing and the existing bundle identifier. Set the
   app target HATRI_INFOPLIST_FILE to App/Info.Candidate.plist for the candidate.
   Do not pass global INFOPLIST_FILE or signing overrides to Swift package targets.
   The CI workflow checks both unsigned simulator and device builds including
   the packaged assets and privacy manifest; these are not release artifacts.
   The current guest build supports the system share sheet (including iPad)
   without extra permissions. Test on actual devices.
5. After native login, verified account deletion, community safety and all
   review gates are complete, set the version and a unique increasing build
   number in Xcode; create a Release archive for a generic iOS device.
   Validate the archive, review its privacy report and SDK requirements, and
   distribute to App Store Connect via Xcode Organizer. Run TestFlight
   acceptance before submission. Do not sign or upload the current preview
   as a production candidate.
6. Complete the [App Store listing working copy](ios/APP_STORE_LISTING.md),
   actual screenshots, age rating, App Privacy, agreements and export
   compliance questionnaire. Provide reviewer access if needed.

## Windows-friendly signed TestFlight upload

Use the existing **Native preview builds** workflow on main, selecting
`ios-release` only after successful exact-main push regression, backend deployment,
and verified production admission. It uses a macOS runner, validates the Apple
distribution archive and exported IPA (including exact version/build, native OAuth
configuration, signing team, release entitlements and bundled privacy manifest),
then uploads a build to App Store Connect (not public review).
The normal PR and preview jobs never receive signing credentials.

Create the `ios-release` GitHub environment restricted to main, with owner
approval where supported. Configure environment variables HATRI_IOS_TEAM,
HATRI_GOOGLE_IOS_CLIENT_ID, HATRI_ASC_KEY_ID and HATRI_ASC_ISSUER_ID, and environment
secrets HATRI_IOS_CERTIFICATE (base64 Apple Distribution p12),
HATRI_IOS_CERTIFICATE_PASSWORD, HATRI_IOS_PROFILE (base64 App Store provisioning
profile with Sign in with Apple capability), HATRI_ASC_PRIVATE_KEY (raw Apple
App Store Connect API p8). Limit the upload key to the necessary App Store Connect
role. Keep these separate from the Worker Apple identity revocation key; never
commit or paste them into a chat. Register the app record before the upload.
Use an increasing build number each upload. CI stores no signing files or IPA artifact.
Before attempting a signed archive, manually dispatch **Native preview builds**
on main with `ios-preflight`. The protected job checks exact-main regression,
all signing/upload variable and secret formats (reporting field names only),
and the live native admission/CORS gate. It does not archive, upload or
change the backend. A preflight pass is NOT proof of the certificate/profile
pair, Apple API authorization, provider login, or device acceptance; the signed
release job repeats the checks and verifies the actual archive and exported IPA.
Failure is a blocker; supply the missing configuration through the protected
environment and rerun rather than bypassing the gate.
The owner still needs to verify Apple processing, run TestFlight on real devices,
complete metadata/privacy labels, and authorize final App Review submission.

For the live gate use `node scripts/verify-ios-release.cjs` after the operator has
deployed the Worker, applied reviewed migrations and separately verified legacy
retirement and test-user deletion. It checks exact iOS CORS and live capabilities,
not real credential exchange. Confirm the Apple provider is enabled in Firebase
Authentication for the native iOS integration. Apple sign-in is now native iOS only: do not add a browser Services ID flow or disable the Firebase Apple provider used by iOS. Existing Apple-linked accounts remain intact; direct Apple-only account recovery and revocation to Hatri on iOS, and retain the independent support route. Keep signed candidate functionality gated until
device acceptance. The production erasure gate and Pages release mode must be
coordinated using the existing fresh-launch cutover documentation.

## Isolated iOS TestFlight rehearsal (before production admission)

The existing `hatri-staging` preview uses production Firebase accounts and must
never enable erasure. The rehearsal workflows use a separate internal-only app
(`app.hatri.mobile.rehearsal`, launcher **Hatri Rehearsal**), origin
`capacitor://ios-rehearsal.hatri.app`, and Worker
`https://hatri-ios-rehearsal.kinjangid09.workers.dev`. The production build,
bundle ID and rollout flags are unchanged. Only public catalogue images are
shared, read-only. Do not use production accounts, keys for Apple revocation,
or copy any existing private records into the rehearsal resources.

One-time owner setup:
1. Create a **separate** Firebase project, web app and iOS app with the rehearsal
   bundle ID. Enable Google and Apple authentication. Download the rehearsal
   iOS configuration and copy its `CLIENT_ID` (not the production one); use
   the web application's Firebase config as JSON, with quoted property names.
2. In Apple Developer, create a new explicit, **primary** App ID for the
   rehearsal bundle and enable Sign in with Apple. Do not group it with the
   production App ID. Create a separate Sign in with Apple revocation key
   scoped to that primary App ID, and an App Store distribution provisioning
   profile for rehearsal. Create a separate App Store Connect app record.
   The existing team's distribution certificate may be reused; the production
   provisioning profile and production Apple revocation key cannot.
3. In the same Cloudflare account create an empty D1 database named
   `hatri-ios-rehearsal` and a new empty R2 bucket named
   `hatri-ios-rehearsal-media`. Do not import production or shared staging
   data. Use a Cloudflare token with only necessary account Worker, D1 and
   R2 permissions. Resource checks require the exact new database name and
   UUID and the new media bucket before applying migrations.
4. Create a GitHub environment named `ios-rehearsal`, restricted to main, with
   owner approval. Configure the same variable/secret **names** as
   `ios-release` above, but with rehearsal-specific Google client and
   provisioning profile; the ASC upload key and team's distribution certificate
   may be reused. Add these extra environment variables:

   - `HATRI_IOS_REHEARSAL_FIREBASE_CONFIG`: rehearsal web config JSON
   - `HATRI_IOS_REHEARSAL_DB_ID`: new D1 database UUID
   - `HATRI_REHEARSAL_APPLE_KEY_ID`: rehearsal Apple sign-in revocation key ID
   - `HATRI_IOS_REHEARSAL_ISOLATED`: `1` **only** after confirming the
     separate resources, test-only identities and primary App ID/key.

   Extra **secrets**: `HATRI_IOS_REHEARSAL_CLOUDFLARE_TOKEN` (scoped Cloudflare
   token), `HATRI_REHEARSAL_APPLE_PRIVATE_KEY` (raw separate Sign in with Apple
   p8; not ASC API key). Never share private key contents in chat or Git.

   To enable photo review, set the optional environment secret
   `HATRI_REHEARSAL_REVIEWER_UID` to one Firebase Authentication UID from
   the rehearsal project. Redeploy the rehearsal backend whenever it changes
   or is removed. This grants the designated account private access to every
   pending rehearsal photo. The production moderation queue stays separate.

5. After exact-main regression passes, run **Hatri staging preview** with
   `target=ios-rehearsal` on main and approve. It checks the isolated resource
   names, applies the tracked migrations to the dedicated database only,
   deploys with the rehearsal secret, and verifies the exact CORS/status gates.
   Then run **Native preview builds** with `platform=ios-rehearsal` and a unique
   numeric build number. The workflow validates the isolated web bundle,
   profile bundle ID and signed/exported archive, then uploads only an internal
   TestFlight build to the rehearsal app record.

Test with two different accounts. Upload a dish photo from the ordinary
account. Confirm a guest cannot see the pending post. In the designated
account, open **Explore → My profile → Review photos**. Check the photo,
dish, author, caption and tags. Skip leaves it pending. Approve for test
feed publishes only the version you checked. An edit requires another
review. Confirm the approved post appears for a guest and that the
moderator's personal grid contains only their own posts.

On your iPhone install that internal build via TestFlight. Use disposable
accounts in the new project. Verify guest navigation, Google and Apple login
(including Hide My Email), new kitchen state, saved recipes, comments, Explore,
terms, blocking/reporting, moderation visibility, logout and fresh login;
verify deletion of each provider account with Apple token revocation, removal
of private content, and inability of stale sessions to recreate erased data.
Record results and confirm production legacy accounts/content have a separately
reviewed migration/retirement and moderation plan. No rehearsal success
automatically enables production. Do not submit the rehearsal app for review.
After acceptance, configure the actual production Worker using its separate
Apple key, then rerun `ios-preflight` and `ios-release` on the real App Store
record. For production rollout follow the fresh-launch cutover documentation.

## Store URLs after the web release is verified

- Privacy and support: https://hatri.app/privacy.html
- Account deletion request: https://hatri.app/privacy.html#delete-account
- Community standards: https://hatri.app/privacy.html#community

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

### Android CI dependency cache

The unsigned native preview job uses Google's documented hosted Maven Central
mirror for the entire Gradle invocation, including Capacitor buildscript and
project dependencies. Google Maven and the Gradle Plugin Portal remain unchanged.
The CI-only init script is explicitly passed to Gradle; local and signed builds
continue to use their normal repositories. The workflow checks repository routing
offline, caches downloaded Gradle dependencies, and warms the shared cache on
main when dependency or build configuration changes. HTTP 429 stops the build
instead of repeatedly contacting a rate-limited repository; bounded retries
remain for transient 5xx errors. Actual APK and unsigned AAB compilation and
package verification remain mandatory.
