# Hatri — App Store working copy

**NOT FOR SUBMISSION** until signed-device, privacy, deletion and community
acceptance gates in the mobile runbook have passed. Do not describe any
unavailable feature in the uploaded listing.

| Field | Draft |
| --- | --- |
| App name | Hatri |
| Subtitle | Cook with what you have |
| Bundle ID | app.hatri.mobile |
| Primary category | Food & Drink |
| Pricing | Free (initial release; no paid products) |
| SKU | HATRI-IOS-001 (verify uniqueness) |
| Initial version | 1.0.0 (proposed; match uploaded binary) |
| Primary language | English |
| Support URL | https://hatri.app/privacy.html#support |
| Privacy Policy URL | https://hatri.app/privacy.html |
| Marketing URL | https://hatri.app/ |
| Copyright | 2026 Hatri (owner to confirm rights-holder name) |
| Keywords | cooking,recipes,ingredients,meal planner,shopping list,Indian food,vegetarian,Hindi |

## Description

Deciding what to cook doesn't have to be the hardest part of cooking.

Hatri suggests recipes using the ingredients already in your kitchen. Choose
what you have, see what is ready to cook, discover dishes that need a few
more ingredients, and plan what to make next.

- Browse recipes and detailed cooking methods.
- Find meals using your available ingredients, dietary preferences and available time.
- Keep a shopping list of missing ingredients.
- Plan meals on your Table.
- Use Hatri in English or Hindi.

For the full authenticated candidate, append these lines **only after the
corresponding signed-device checks pass**:

- Sign in with Apple or Google to keep your pantry and saved recipes in your
  private account across devices.
- Discover food photos from other cooks in Explore and share your own dishes.
  Report content or block users when needed.

Promotional text (optional): Spend less time deciding what to cook. Find meal
ideas using ingredients you already have.

Do not promise that every image or function works offline unless the
signed-device test proves it.

## App Store Connect and review checklist

- Register the exact bundle ID, create the iOS app record, and choose a unique
  SKU (suggested: HATRI-IOS-001). Confirm app name availability.
- Use the approved opaque full-bleed 1024x1024 app icon already in the Xcode
  asset catalog. Use real screenshots from the release candidate (not
  mockups): pantry, recipe suggestions, measured recipe, shopping list and
  Table. Capture both iPhone and supported iPad screen sizes. Check current
  App Store Connect screenshot specifications before uploading.
- Complete current age-rating questionnaire honestly, reflecting any enabled
  UGC, moderation controls and external links. Complete export compliance
  questions based on the actual encryption in the submitted build.
- Complete App Privacy based on actual Firebase/Worker/R2 traffic, production
  logs, SDK privacy reports and policy. Review email/name/user IDs, user
  content, kitchen and activity data, diagnostics and purchases if enabled.
  The target declares linked account identifiers and user content for app
  functionality; reconcile these declarations with the final signed archive. Do not declare tracking unless actual practices meet
  Apple's tracking definition.
- Verify policy, support and full deletion flow. Provide reviewer account or
  equivalent review access when login is enabled, with precise instructions.
  For Sign in with Apple, verify token revocation and account deletion.
- Test signed build on real iPhone and iPad, including fresh install, upgrade,
  offline/weak connectivity, safe areas, keyboard, accessibility, account
  switching, deletion, sharing, and community if enabled. Distribute through
  TestFlight first.
- Submit only the verified signed distribution archive; no debug, simulator
  or unsigned preview build. Keep signing keys and reviewer credentials in
  approved private channels, not GitHub.

## Reviewer notes draft

Hatri is a pantry-first cooking and meal planning app. The interface and
catalogue are bundled locally; network access is used for recipe photos and
enabled account features. To review guest cooking, select pantry ingredients,
open a recipe, add a missing ingredient to Shopping list and add the recipe
to Table. Add actual login, deletion and community instructions only for the
features present in the submitted binary.

## Signed-device acceptance record

Use a disposable test account for each provider; never delete the owner's real
account. Record the exact Git commit, TestFlight version/build, device model,
iOS version, tester, date and pass/fail evidence without account identifiers,
tokens or private user data. A failure blocks App Review. The following cases
must be completed for the actual submitted build, not merely inspected in source:

| Scenario | Acceptance |
| --- | --- |
| Guest / fresh install | Pantry, recipe search, shopping list, Table, language, appearance and share work without sign-in; no unwanted permission prompts. |
| Apple and Google | Each system sign-in flow succeeds; cancellation returns to guest; sign-out and account switching do not leak previous account data. Test Apple's Hide My Email option. |
| Private sync | Update pantry and saved recipes using two devices; edits survive reload/upgrade and retry correctly after weak/offline connectivity. |
| Apple deletion | Fresh Apple reauthentication succeeds, revocation is confirmed by the backend, all user-linked records and media are erased, and the old identity cannot access its erased kitchen. |
| Google deletion | Confirm D1 and media erasure before Firebase identity removal; cancellation leaves data unchanged. |
| Voice search | Confirm English/Hindi on-device recognition, microphone/speech consent and denial, no off-device audio, and typing fallback when the locale is unavailable. |
| Community | Read approved posts/comments; verify new/edited content waits for moderator approval, report/blocked content behavior, and blocking is bidirectional. Test camera/gallery permission denial and report removal. |
| Accessibility and layout | Test iPhone and supported iPad portrait/landscape, dynamic text, VoiceOver, safe areas, keyboard and system sharing. |
| Privacy and support | Open all policy/support links, test support-email receipt, inspect actual signed SDK privacy report and compare network/data handling with declared privacy labels. |
| Upgrade and failure | Install a later build over the earlier one, inspect account state, offline recovery and failed requests; verify guest still works when native admission is closed. |

## App Review preparation

- After protected preflight and signed upload succeed, wait for Apple processing.
  Assign the selected version/build to an internal TestFlight tester group; use
  the [official procedure](https://developer.apple.com/help/app-store-connect/test-a-beta-version/add-internal-testers).
  A successful upload is not App Review approval.
- Capture actual screenshots after device acceptance: pantry ingredients,
  tailored suggestions, recipe details, shopping list, Table, Explore (only if
  enabled). Remove personal account details and avoid mockups. Use the current
  [screenshot specifications](https://developer.apple.com/help/app-store-connect/reference/app-information/screenshot-specifications).
- App Privacy questionnaire evidence: account name/email/user ID, private
  kitchen/saved/activity data, community text, user photos and moderation data
  are handled for app functionality. Reconcile linked data, third-party SDKs,
  server logs and any analytics with the final privacy report and actual traffic
  before entering labels; do not guess about diagnostics or tracking.
- Provide reviewer access via App Store Connect's private review information if
  needed, not GitHub. For an authenticated build, explain that Profile offers
  Apple/Google sign-in and permanent deletion, and that Explore submissions
  require moderation. Provide specific instructions for testing report/block
  behavior and account deletion with disposable accounts.
- Confirm country availability, legal seller identity, age-rating answers,
  encryption/export compliance and agreements in the owner's console. Select the
  accepted build, complete the final review fields, and obtain owner approval
  before submitting to Apple. No automated public release is authorized by a
  TestFlight upload.
