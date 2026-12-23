# Hatri — Ingredient-first Indian meal planner

[Open Hatri](https://hatri.app/)

Hatri is an installable Progressive Web App (PWA) for recipe suggestions, ingredient-based cooking, meal planning and food-photo sharing.

## Repository map

| Location | Responsibility |
| --- | --- |
| `index.html` | Application shell, UI and planner logic |
| `src/catalogue/` | Authored recipe collections, details and method reviews |
| `src/i18n/` | Hindi recipe dictionaries and runtime translations |
| `src/account/` | Firebase authentication, activity, comments, Explore and legacy media compatibility |
| `src/state/` | Private planner/preferences state helpers |
| `src/ui/` | Hero carousel, ingredient imagery and catalogue preview |
| `sw.js`, `manifest.webmanifest`, `icons/` | PWA offline shell and install metadata |
| `cloudflare/` | Worker API, catalogue image delivery, D1 migrations; isolated Admin Studio in `cloudflare/admin/` |
| `functions/`, Firebase rules/config | Legacy Firebase compatibility, rollback and emulator coverage |
| `images/photos.json` | Dish-to-image mapping; catalogue photo inventory in `cloudflare/catalogue-archive.json` |
| `docs/Hatri_Recipe_Catalog.xlsx` | Reviewed recipe catalogue spreadsheet |
| `content-review/` | Editorial review provenance; published photos belong in R2, not draft folders |
| `scripts/` | Build, verification, migration and publishing automation |
| `tests/` | Source, browser and backend regression; historical app only in `tests/fixtures/legacy-app/` |
| `.github/workflows/` | Regression (including image dry-run), Pages publication, staging, Admin and native preview |

Use GitHub for source, Cloudflare D1 for production catalogue and application data, and R2 for production images and media. Firebase retains authentication and the existing explicitly supported legacy compatibility path. The deployment configuration selects the release mode.

## Development and release

1. Read [AGENTS.md](AGENTS.md) and the [Hatri rule book](HATRI_RULEBOOK.md).
2. Run `npm ci`, then restore the exact catalogue test fixtures with `python3 scripts/catalogue-cleanup.py fixtures` (full history and, for newer photos, the configured verified R2 fixture reader).
3. Run `npm run build` to generate `dist/`. The build maps organized source files to stable published URLs, bundles the account SDK locally and generates a content security policy. Do not edit or commit generated output.
4. Serve the build with `python3 -m http.server 8000 --bind 127.0.0.1 --directory dist`.
5. Install the pinned Playwright Chromium and WebKit browsers, then run `npm test` and `npm run test:webkit`. Set `HATRI_STAGED_SITE=dist` for the published-site smoke test. Firebase emulator checks are described below. The complete regression gate must pass before merge or release.

Keep new frontend modules in the relevant `src/` group. Register new browser entry files in `scripts/frontend-sources.cjs`, `index.html`, and the service-worker shell as appropriate. Update the offline cache version with `npm run release:cache:fix`. Do not commit locally restored image fixtures: the full catalogue is delivered through R2 in production.

## Operational guides

- [Deployment](docs/DEPLOYMENT.md)
- [Authentication and Firebase compatibility](docs/AUTH_SETUP.md)
- [Catalogue batch release](docs/CATALOGUE_BATCH_RELEASE.md)
- [Admin Studio](docs/HATRI_ADMIN.md)
- [Explore release](docs/EXPLORE_RELEASE.md)
- [Fresh-launch release gates](docs/FRESH_LAUNCH_CUTOVER.md)
- [Historical migration records](docs/archive/MIGRATION_HISTORY.md) and [winter recipe batch](docs/archive/WINTER_RECIPES.md)

A PWA is not a signed Android APK or iOS IPA. The `mobile/` folder contains native integration notes. Google OAuth and production services require their matching configuration; never commit credentials or private data.
