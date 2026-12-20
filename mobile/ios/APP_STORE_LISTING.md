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
| Primary language | English |
| Support URL | https://hatri.app/privacy.html#support |
| Privacy Policy URL | https://hatri.app/privacy.html |
| Marketing URL | https://hatri.app/ |
| Copyright | 2026 Hatri (owner to confirm rights-holder name) |
| Keywords | cooking,recipes,pantry,meal planner,shopping list,Indian food,vegetarian,Hindi |

## Description

Deciding what to cook doesn't have to be the hardest part of cooking.

Hatri suggests recipes using the ingredients already in your kitchen. Choose
what you have, see what is ready to cook, discover dishes that need a few
more ingredients, and plan what to make next.

- Browse recipes and detailed cooking methods.
- Find meals using your pantry, dietary preferences and available time.
- Keep a shopping list of missing ingredients.
- Plan meals on your Table.
- Use Hatri in English or Hindi.

Add accurate copy about private account sync, saved recipes and community
only after these features work in the submitted build. Do not promise that
every image or function works offline unless the signed-device test proves it.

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
