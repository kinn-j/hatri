# Hatri Admin Studio — isolated editorial foundation

This is a separate Worker, not a replacement for the production API, website, database, or image delivery Worker. It is disabled by default. The HTML sign-in shell is public; all catalogue and draft data, images and mutations require an explicitly configured Firebase Google account UID and a live account/revocation check. Do not add the portal to the public app or its service-worker cache.

## What is supported
- Real counts, English/Hindi search and cursor-paginated browsing of a specifically pinned, previously verified D1 catalogue snapshot.
- Recipe details, private new/edit drafts, revision conflicts, advanced source metadata retained alongside editable names, categories, regions, diet, ingredient IDs, quantities, steps and image references.
- Existing public recipe image preview; optional private WebP staging via a dedicated R2 bucket. Client decodes/resizes to at most 1200px, Worker limits upload to 512 KiB and checks container signature, size and SHA-256 metadata; repeated identical content is deduplicated per draft. Staging is not publication or complete server-side image decoding.
- All writes target hatri_admin_drafts or the separate ADMIN_MEDIA bucket. There is no publish endpoint, no production content mutation, no user data access, no database migration or quota upgrade automatically performed.

The current production catalogue accepts only exact-parity snapshots. Arbitrary remote edits must **not** bypass that check: before publication build the complete release importer, reconcile IDs and full metadata (including legacy rows, measured quantities, optional links and Hindi, duplicate names, ingredient/category/region references, photos, Excel), independently verify the staged object bytes and decode, generate a compatible offline bundle, test on staging, and implement an atomic version pointer and rollback. Do not publish drafts by copying their JSON directly into catalog_v_recipes. The admin snapshot is fixed by configuration and may differ from the currently deployed bundle; display and verify the snapshot before editing. Drafts can preserve old source metadata; publishing must regenerate derived fields, never trust stale values.

## One-time owner setup (after PR and CI pass)
1. In Firebase Authentication -> Users, identify your own Google account's UID. Keep it private. In Authentication -> Settings -> Authorized domains, add the actual new admin Worker hostname. Do not change the public app's auth configuration.
2. Cloudflare: identify the existing hatri-db D1 ID and the already verified 64-character catalogue snapshot (use the configured production CATALOGUE_PREVIEW_SNAPSHOT or an independently verified snapshot). Check free-plan usage. Create a separate **private** Standard R2 bucket named hatri-admin-drafts if there is adequate free quota; do not enable public access or use the production user-media bucket.
3. In a clean checked-out merged revision, from cloudflare/admin, copy wrangler.example.toml to a local wrangler.toml (do not commit local IDs/configuration). Replace the placeholders with the D1 ID and verified snapshot, keep HATRI_ADMIN_ENABLED="0" until setup is verified. Use the existing public Firebase web API key from the app configuration, not an Admin SDK key. Authenticate the CLI locally with the correct account.
4. Apply ONLY the additive admin schema, and deploy the isolated Worker:
   - npx wrangler@4 d1 execute hatri-db --remote --config wrangler.toml --file schema.sql
   - npx wrangler@4 deploy --config wrangler.toml
   - npx wrangler@4 secret put HATRI_ADMIN_UID --config wrangler.toml
   - npx wrangler@4 secret put FIREBASE_WEB_API_KEY --config wrangler.toml
5. Verify the deployed URL and authorized Firebase domain, then change HATRI_ADMIN_ENABLED to "1" in the local config and redeploy. Do not enable or deploy the public API again for this portal. Use the Worker URL returned by Wrangler; the hostname is not assumed here.
6. Verify: signed-out request to /api/status returns 401; other Google account returns 403; allowed account can see actual counts; search a known dish, edit a draft and re-open it after reload; upload a photo and verify a mapped preview; confirm live dish and production R2 are unchanged; verify revision conflicts across two tabs. Sign out and confirm the data is cleared. The UI uses in-memory auth for this private workspace. No direct browser write credentials are provided.

The isolated Worker can be disabled by setting HATRI_ADMIN_ENABLED="0" and redeploying. Keep the draft table and bucket for recovery. Staged objects are not automatically deleted: monitor bucket usage and review unused objects before removing them; only an owner may perform this cleanup. Do not delete the live catalogue or the existing user media. A successful merge does not mean the portal is deployed or enabled.

## Tests
Run node --test tests/hatri-admin.test.cjs on Node 22 (uses the built-in SQLite module; no new packages). The standard npm test glob also includes it. Full repo regression gates remain mandatory. Live Firebase popup, real D1/R2, quota and release compatibility require the owner's deployment checks.

## Release isolation
The four reviewed files under cloudflare/admin (worker.mjs, ui.mjs, schema.sql and wrangler.example.toml) are deployed separately and do not require production API deployment for a Pages release. The public release planner remains fail-closed for unknown Cloudflare files and all production API/migration changes, including changes made alongside admin edits. Never mark the public backend verified merely to publish an admin-only change. The admin still needs its own deployment and live checks.

## Batch release preparation (new recipes)
Apply the additive admin schema again, then deploy the isolated admin Worker. In Studio import a JSON array of up to 20 objects shaped as {"imageFile":"unique.webp","recipe":{...}} with the corresponding image files, or create drafts individually. The recipe includes English/Hindi names, diet, category/region IDs, pantry IDs (optional IDs end in ?), exact mandatory IDs, paired quantity and method lines, and releaseMeta: {prep:5,cook:20,soak:0,serves:2,occasions:["Daily"],amountIds:[["ingredient-id"]]}. Each measured line maps explicitly to one or more pantry IDs. Use real existing ingredient, category and region IDs. The initial release compiler accepts new recipes only, not edits to existing dishes or additions to the pantry taxonomy. It detects normalized English identity/slug duplicates and identical photo bytes within the batch; human review is still required for semantic duplicates and food accuracy.

Select draft revisions in the Drafts tab, click Validate and prepare, and export the frozen candidate with all of its photos. The package has a content hash; the original selected revisions and photo mappings remain frozen even when drafts change. A candidate does not affect public D1 rows, app code, or production images. Independently compile it on a machine with Python and Pillow, using the current verified catalogue export:

    python scripts/compile-admin-release.py hatri-release-<id>.json verified-base/catalogue.json candidate-output

This independently decodes each WebP, checks hashes and mappings, creates a new catalogue snapshot with existing rows preserved, tests the normalized SQL in SQLite, emits rollback SQL and an Excel-compatible CSV of added dishes. It deliberately marks the candidate non-published. Do not upload that SQL as an active catalogue or mark the backend verified. The compatible offline/public runtime importer, full workbook reconciliation, live image audit, atomic activation and rollback gate remain required before direct publishing. Do not treat a prepared candidate as published.


## Automated Cloudflare deployment

Use **Actions → Deploy Hatri Admin Studio** from the merged main branch. This workflow provisions only the separate hatri-admin Worker, the additive admin tables in the existing hatri-db, and a dedicated private Standard R2 bucket named hatri-admin-drafts. It discovers the production D1 database ID and, where configured, reuses the exact CATALOGUE_PREVIEW_SNAPSHOT pinned on hatri-api. If that pin is absent, it accepts a snapshot input only after confirming the snapshot exists in D1; otherwise it requires exactly one snapshot and fails closed. It verifies the snapshot has recipes and ingredients before deployment.

The Cloudflare token used by the workflow must have account-level permissions for **Workers Scripts Write/Read**, **D1 Read/Write**, and **Workers R2 Storage Read/Write**. It first uses the existing HATRI_STAGING_CLOUDFLARE_TOKEN repository secret; a dedicated HATRI_ADMIN_CLOUDFLARE_TOKEN secret may be used instead. The Firebase web API key is read from auth.js and checked against the Admin sign-in bundle; it is a public web-app key, not a service-account credential.

First run the workflow with action **provision**. This applies only the idempotent admin schema, creates the separate private bucket if it does not exist, and deploys the Worker with HATRI_ADMIN_ENABLED=0. The workflow prints the actual Worker URL. In Firebase Authentication → Settings → Authorized domains, add only that hostname (not the full URL). Add a GitHub Actions repository secret named HATRI_ADMIN_UID containing the owner's own Firebase Authentication UID. Do not put the UID in source control or chat.

Then run the workflow with action **enable** and confirm the Firebase domain has been added. The workflow deploys with HATRI_ADMIN_ENABLED=1, stores the UID as a Worker secret, and verifies that the root page returns 200 and the unauthenticated API returns 401. Choose **disable** at any time to turn off the portal without deleting its draft tables or bucket. If D1 contains multiple snapshots and the production Worker has no CATALOGUE_PREVIEW_SNAPSHOT pin, provide the exact already-verified 64-character snapshot in the workflow input; the workflow will reject an unknown snapshot.

Cloudflare R2 buckets are private by default; this workflow does not enable a public bucket domain. The workflow never deploys or changes hatri-api, the public Pages site, catalogue rows, live catalogue images, or user-media objects. Its D1 changes are limited to the two CREATE TABLE IF NOT EXISTS admin tables in schema.sql.

**Important scope:** this deployment makes the private editor and release-candidate preparation UI available. It does not switch on direct publishing to the live catalogue. Drafts and prepared release packages remain separate from live recipes until the independently validated catalogue importer, full parity checks, atomic activation and rollback gates are completed.
