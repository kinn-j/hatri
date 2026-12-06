# Hatri migration — approved architecture and gates

GitHub retains source, GitHub Pages remains the web host, Firebase Auth retains existing identities (including anonymous like-only identities), and Cloudflare becomes the backend and public content host. Stay on free plans; no R2 or paid upgrade without owner approval. Free quotas are not an uptime guarantee. This phase changes no production client, deployed rules, existing assets or offline shell.

## Setup (owner)
1. Create a free Cloudflare account, enable MFA, and create a D1 database named hatri-db in the dashboard. Do not enable paid services.
2. Use a local checkout of this branch. Copy cloudflare/wrangler.example.toml to a private local configuration outside tracked files or use it locally with the actual database ID (never commit credentials). Run Wrangler commands from cloudflare using --config pointing at that configuration; if outside cloudflare adjust main and migrations_dir paths accordingly.
3. Authenticate Wrangler locally using npx wrangler login. Apply migrations locally first: npx wrangler d1 migrations apply hatri-db --local --config wrangler.example.toml (after substituting the real database ID in a local copy; use that copy's filename). Run npx wrangler dev --config <local-config> and check GET /health. Only after review, use --remote to apply to the new empty D1 database and deploy the Worker with npx wrangler deploy --config <local-config>.
4. Report the public Worker URL and D1 database name, not tokens or passwords. The health endpoint is the only exposed API at this stage. No Firebase service should be disabled.

## Twenty-step roadmap
1. Audit dependencies and baseline performance.
2. Create free Cloudflare account.
3. Configure D1.
4. Create schema and migration scripts (initial catalogue schema in this PR).
5. Configure Workers API (health endpoint only in this PR).
6. Verify Firebase ID tokens at backend: signature, issuer, audience, expiry, UID and anonymous restrictions. Deny by default.
7. Migrate dish and ingredient images to static assets, verify exact mappings and decodability.
8. Export/import full recipes, measured ingredients, Hindi translations, stable legacy names, all tags and metadata; extend schema based on inventory before import.
9. Publish versioned static catalogue and incremental updates, atomic validation and rollback.
10. Migrate preferences and bookmarks with owner-scoped access.
11. Migrate comments, likes, reports, replies, cascade deletion and realtime behavior.
12. Migrate pantry, Table, cart, activity consent and reels. Existing video binaries require a separately approved storage solution; do not silently disable uploads.
13. Build private admin portal, authenticated publishing and workbook export.
14. Verify all browser, offline, security, Firebase and regression contracts.
15. Disconnect Firestore and other non-auth Firebase services only after verified cutover, backup and rollback rehearsal.
16. Remove redundant GitHub assets only after successful cutover; do not rewrite history.
17. Optimize images, preserve existing minimum dimensions and correct photo identity.
18. Lazy-load images, render progressively without limiting suggestions, cache locally.
19. Benchmark cold/warm startup, search, pantry, scrolling, slow/offline devices and free quota consumption.
20. Compare with baseline and document results in rulebook; reject unacceptable regressions.

## Transition contract
Existing rulebook requirements remain active until each corresponding replacement is implemented and tested. The schema is a draft foundation, not a complete catalogue representation; no import or user data movement in this PR. Keep stable English recipe identity and Firebase UID, preserve bilingual offline content and all existing features. Do not fetch database rows for every pantry or search action. Never store image binaries in D1. Do not expose admin credentials in GitHub or browser code. Use explicit authorization and parameterized SQL. All existing regression gates remain mandatory. No production cutover until tests pass and rollback is verified.

## Phase 2 — authentication probe
The deployed health endpoint and DB binding were verified by the owner. The eight tables were created manually; do not apply 0001 remotely again until migration history is reconciled. The next Worker exposes GET /auth/check only as an identity probe; no user data is returned and no database writes are available. Verify RS256 signatures against Google's fixed securetoken public JWK endpoint, project audience/issuer, subject, timestamps and provider; anonymous identities are denied on this registered-only route. Tokens belong only in Authorization headers, never URLs or logs. No service account key is needed. Preflight includes real RSA signature and rejection tests. Before private data endpoints, implement explicit resource ownership, revocation/disabled-account policy, rate limiting and restricted browser CORS. The probe does not yet integrate the existing frontend and does not check immediate revocation. Deploy after all checks pass and verify real Firebase tokens securely, never sharing them in chat. Keep Firestore active.

## Live authentication verification
After both PR and main checks pass, deploy the updated cloudflare/worker.mjs to hatri-api first, retaining DB binding. Verify /health and anonymous /auth/check as before. Open https://kinn-j.github.io/hatri/?authDiagnostic=1 after the new Pages deployment, sign in using Google, open the Profile drawer and click Test backend connection below the account sync status. Share only the pass/fail text, never a token or authorization header. This tests real Firebase credentials without moving user data. Remove the temporary diagnostic after success. Immediate token revocation and owner authorization remain prerequisites to private data migration.

The temporary diagnostic must be attached directly after the visible Profile drawer sync status, not the legacy Account panel; remove stale diagnostic controls when rerendering or signing out.

## Phase 3A — immutable catalogue staging export (no cutover)
The owner confirmed the live authentication probe passed after PR #97. Capture the consolidated browser catalogue in the existing mandatory Excel reconciliation test. Export exact legacy names, category/region mappings, diet, raw pantry IDs, resolved required and measured ingredient IDs, methods, authored translations, hostel equipment and image paths. Preserve untranslated entries as null for review rather than inventing content. The staging format is not the final normalized eight-table schema: no production catalogue rows or version marker are written. The export verifies a real SQLite round trip and repeat import isolation. Existing workbook and browser checks are retained.
To produce files from a clean checkout of the verified commit, install pinned dependencies and Playwright Chromium, then run:
```sh
HATRI_CATALOGUE_EXPORT_DIR=/tmp/hatri-catalogue node --test --test-name-pattern="all 1096" tests/regression.cjs
```
Use a fresh output directory. This emits catalogue.json, catalogue-stage.sql and manifest.json; do not commit generated files or run the SQL remotely until reviewed. The staging SQL creates only catalogue_stage and never alters the existing eight tables. Do not reapply 0001. Remaining gates before remote import or activation: verify all Hindi fields, component-recipe links, image files, pantry metadata and row mappings, preserve pantryGroups in the migration design, verify D1 staging import and digest against the local export, design normalized import and atomic activation/rollback, and retain the current static catalogue. No R2, private user data, frontend changes or paid services in this phase. The temporary auth probe is retained until a separate tested cleanup.

## Phase 3B — automated package and review report
Chromium's existing mandatory full regression job generates the staging package after the Excel audit; WebKit continues the same audit without writing files. A separate verification step reconstructs the SQL and manifest from the exported JSON, checks exact equality, checks local image paths and reports translation, ingredient and component gaps, and rehearses snapshot-only rollback in SQLite. The artifact is uploaded only on success of the Chromium job's preceding steps. The aggregate regression gate still requires both browsers and Firebase. Download the artifact named hatri-catalogue-<commit SHA> from the successful main regression run. It contains catalogue.json, catalogue-stage.sql, manifest.json and validation-report.json. Review the report before remote import. Content gaps are explicit review findings, not ignored or automatically fixed; activationReady is always false at this phase. Pantry groups now form part of the hashed staging payload. This format change is only for fresh staging tables; do not run it over a previously created incompatible catalogue_stage schema. No remote database access, credentials, production Worker changes, or frontend cutover. All existing gates remain mandatory.

## Phase 3C — catalogue review corrections
The successful PR #99 main export (1351 recipes, 422 ingredients) identified four exact pantry label translations, the optional obsolete tulsileaves reference in Panchamrit, and a Samosa component in Amritsari Chole Samosa Chaat. Fix the source labels and canonical tulsi ID; retain the existing Samosa recipe link and readiness behavior. Export explicit component relationships and validate the existing target; no new selectable samosa ingredient. The image audit now groups external references by exact source URL and proposes deterministic keys; the 329 references represented 223 distinct URLs in the reviewed snapshot. Proposed keys do not constitute verified copies. Check license, identity, content type, decodability and availability before downloading or moving assets; keep existing image URLs and do not activate R2 or paid storage here. Normalized schema import and remote D1 validation remain future gates. No production database writes.

## Phase 4 — consolidated versioned import rehearsal
Generate normalized import, snapshot-only rollback and verification queries alongside the existing artifact. The additive versioned tables intentionally leave the original manually created eight tables unchanged; every source recipe/ingredient payload and pantry grouping is retained. Stable IDs derive from exact legacy names. Indexed category, region, pantry, required and measured relationships are foreign-key checked. Measured optional state is nullable rather than guessed; existing pantry/required links remain authoritative. Samosa links point to the recipe. SQLite checks the complete row round trip, repeated import and rollback without publishing. No Worker or frontend change. The SQL can be imported only after successful main checks and explicit review, preferably into a separate staging D1 database. Do not apply 0001 again. Compare remote rows with the report's expected counts and canonical SHA256 hashes (JSON arrays in schema column order, sorted by canonical JSON); counts alone do not establish equality. No automated remote writes or activation. Keep the static app and Firestore. External image license and decode validation, remote D1 verification, public catalogue delivery, feature-flagged client integration and user-data security remain necessary before cutover.
