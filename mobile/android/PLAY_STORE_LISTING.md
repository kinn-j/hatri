# Hatri — Google Play listing working copy

Use only after testing the exact signed candidate. This file is a draft, not a declaration submitted to Google.

- App name: Hatri
- Package: `app.hatri.mobile` (keep stable after first upload)
- Default language: English (United States)
- Category: Food & Drink
- Price: Free (initial proposal; no ads or paid features in the existing build)
- Website: https://hatri.app/
- Support: Bowssie@gmail.com
- Privacy policy: https://hatri.app/privacy.html
- Account deletion URL: https://hatri.app/privacy.html#delete-account
- Approved 512 × 512 logo: `android/app/src/main/res/drawable-nodpi/hatri_brand.png` (byte-identical to the approved store icon)

## Short description

Find recipes you can cook with ingredients already in your kitchen.

## Full description

What shall we cook today? Hatri helps you decide what to make using ingredients you already have at home.

Choose the ingredients you have and discover recipes based on what you can cook now, or what you need to buy. Explore Indian and international dishes, use dietary and regional filters, and find inspiration for everyday meals and special occasions.

- Discover recipes based on your own ingredients.
- See ingredients you have and the ones you still need.
- Browse recipe instructions and plan meals.
- Keep a shopping list and a table of dishes you plan to make.
- Use Hatri in English or Hindi.

Hatri is designed for everyday home cooking. Some features require internet access. Account sync and community features must be described only if enabled and verified in the submitted build.

## Screenshots and feature graphic

Capture actual signed Android build on a real phone/emulator after UI review: Cook/ingredient suggestions, ingredient chooser, recipe and availability, shopping list, Table, and Explore. Use approved Hatri branding. Do not use website screenshots, fake device screenshots or mock functionality to represent the Android release. Prepare 1024 × 500 feature graphic separately and review it before submission.

## Data safety review (not final answers)

Audit the exact binary and live service settings, including transitive Android Credential Manager and Firebase dependencies. Confirm which features are enabled, what leaves the device, whether required/optional, purpose, retention and sharing exceptions. Do not assert that data is not collected merely because the backend is free or local storage is used.

| Data flow | Review before declaration |
| --- | --- |
| Account identity | Google/Firebase sign-in, name, email, account identifier and credential handling. Never collect passwords in Hatri. |
| Pantry and saved recipes | D1 authenticated pantry, shopping list, preferences, ratings and table selections; guest-only state stored locally. |
| Photos and other user content | If enabled, R2 photos, D1 captions/tags/comments/reports and public display names; confirm metadata stripping and cleanup. |
| Voice search | On-device English/Hindi recognition after explicit microphone permission; only the transcript is used for recipe search. Verify device denial and model availability. |
| App activity | Optional activity consent, bounded events and retention; inspect actual enabled configuration. |
| Security | TLS/HTTPS, authenticated private routes, no production debug logs; independently verify deletion and retention, including Firebase identity and D1/R2. |
| Third-party libraries | Review Firebase, Google Credential Manager, Capacitor and all transitive dependencies; confirm ads/analytics/diagnostics behavior from actual request inspection. |

## Review and publication gates

Complete Play identity/device verification, content rating, target audience, ads disclosure, app access instructions, data safety, privacy and account deletion. Use a reviewer-access method that does not share the owner's credentials. The app includes Explore and comments; live community admission must verify terms acceptance, blocking, moderation/report handling and safety review before production. Verify all data erasure and support mailbox handling. Run 12+ opted-in testers continuously for 14 days, gather real feedback, fix issues and apply for production access. Google makes the final review decision.
