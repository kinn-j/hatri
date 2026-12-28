# Fresh-launch cutover: essential deployment checklist

This runbook is for a new launch; no legacy Firestore account or community data
needs to be imported. Keep the existing recipe catalogue, offline bundle and
image assets intact. Do not delete the existing Firebase project: Google and
anonymous sign-in still use Firebase Authentication.

## Database and Worker (no client switch yet)

1. In the existing Hatri D1 database, apply the repository migrations in order,
   including `0007_fresh_launch_kitchens.sql`,
   `0008_kitchen_erasure.sql`, `0009_discussions.sql`, `0010_activity.sql`,
   and `0011_media.sql`.
   Use the configured production database, not a newly created database.
2. Provision a dedicated private R2 bucket only after the owner approves the
   R2 subscription and its usage-based billing terms. Disable public R2 access;
   bind the bucket as `MEDIA`. The application reserves at most 2 GiB and
   1000 video slots including pending cleanup, but provider usage outside this
   app and requests are not covered by that cap. No subscription is activated
   by this repository change. Run `npm ci` and `npm run build:worker`; deploy
   `dist-worker/worker.mjs`, not the unbundled entry, to the existing Worker
   with its D1 binding and Firebase public web API key.
3. Open https://hatri-api.kinjangid09.workers.dev/launch/status.
   Confirm HTTP 200 and `schema.kitchen=true`, `schema.discussions=true`,
   `schema.activity=true`, `schema.media=true`, and `bindings.media=true`.
   This is a schema-existence check, not an authenticated integration test.
   If any is false or the route is unavailable, do not switch the frontend.
4. Keep `PRODUCTION_KITCHEN_ERASURE` and `PRODUCTION_LEGACY_RETIRED` disabled
   until every account-linked service participates in deletion and all legacy
   personal data has been retired. Set `PRIVATE_PREFERENCES_PILOT=0` to close
   old D1 pilot routes before switching the website. Do not use the old pilot controls.
5. Keep the public website's media release flag off until the R2 API and
   existing Reels adapter are verified. Verify R2 upload with an actual browser, trusted MP4/MOV/WebM
   duration parsing within the Worker CPU budget, range playback, private
   bucket permissions, owner edit/delete, report/moderator hide, and account
   erasure. Do not enable erasure until the durable R2 deletion queue and
   legacy-data retirement are verified.
6. Configure a daily Cron Trigger (`0 3 * * *`, UTC) on the existing Worker
   before enabling activity or media. Its scheduled handler deletes activity
   older than 90 days, expires abandoned video reservations, and retries R2
   garbage deletion after the upload grace period. Verify a scheduled
   invocation succeeds and monitor failed cleanup. Keep the dedicated bucket
   inaccessible directly and audit orphaned objects before launch.

## Coordinated production release

After all required backend work and preflight checks pass, configure
`PRODUCTION_KITCHEN_MODE=write`, `PRODUCTION_DISCUSSIONS=1` and
`PRODUCTION_ACTIVITY=1` and `PRODUCTION_MEDIA=1` on the Worker only after
staging verification. Verify the status endpoint again. Test authenticated requests with a
test account; never paste an ID token into a chat, public issue or repository.

Run `npm run launch:check -- cloudflare` after enabling the four production
services and disabling the pilot. It checks the live status endpoint without
writing any data. It does not replace authenticated browser tests.
After those tests pass, change `cloudflare/production-release.json` from
`legacy` to `cloudflare` in a reviewed release PR and increment the numeric
cache version in `sw.js`. The normal staging build emits all four backend
meta flags together; do not edit generated HTML by hand. Keep the mode
committed so subsequent deployments retain the same routes. Do not use query parameters to select a production database. Once
the D1 routes are selected they do not fall back to Firebase for writes.
Prevent stale cached clients from accessing old Firestore collections by
publishing the reviewed fresh-launch rules in `cloudflare/legacy-firestore.rules`
only after the replacement is verified. The existing `firestore.rules` remains
in place until cutover. Review the intended Firebase project and any other
applications before replacing rules. Disable/delete the old deployed callable
Functions (`startReel`, `cancelReel`, `publishReel`, `playReel`, `manageReel`,
`reportReel`, `recordActivity`) using the authorized Firebase console/CLI;
Firestore rules alone cannot block Admin SDK writes by those functions.
After retiring old data, retire the comment/reel cleanup triggers as well.
Do not delete the Firebase Authentication project or disable Google/anonymous
sign-in. Disable old Worker pilot write modes and verify stale clients fail
closed. Account deletion remains gated until the legacy personal records have
been retired and R2 cleanup has been tested. In addition to legacy Firebase
personal records, inspect the old D1 private/primary/rehearsal/archive and
associated enrollment/rearm tables; retire obsolete personal records only
through an authorized, reviewed maintenance operation. Do not drop recipe
catalogue tables. After verifying all legacy retirement and erasure tests,
set `PRODUCTION_LEGACY_RETIRED=1` and `PRODUCTION_KITCHEN_ERASURE=1` on the
Worker. Run `npm run launch:check -- cloudflare-erasure`. Only then review a
release PR changing mode to `cloudflare-erasure` and incrementing the shell
cache. The Worker independently requires all four service flags, the R2
binding, required schema objects (including `schema.explore=true`, the Explore post, report, like, profile and cleanup tables/triggers), and legacy-retirement attestation. A missing Explore erasure dependency blocks both the erasure status gate and DELETE before an irreversible tombstone can be inserted. The
attestation is an operator assertion, not an external audit. R2 physical
cleanup remains asynchronous and must be monitored.

Verify on two Google accounts and a guest:
- Pantry, saved dishes, table/cart, ratings and offline recovery.
- Recipe catalogue, Hindi, photos and search.
- Public comments, signed-in posting and replies, owner edit/delete,
  anonymous likes, private reporting and cascade deletion.
- Comments refresh after local mutations and within the active polling cycle
  on another visible device. Hidden or offline pages do not poll.
- Activity starts off, records only allowlisted events after device opt-in,
  stops on opt-out, and is removed by account erasure. Test 90-day cleanup
  and confirm no legacy activity callable is used by the released client.
- Reels: video selection and recording, linked recipe, captions/subtitles,
  upload progress, publish, public and own feeds, deep link, share, edit,
  report, delete, and playback on Chromium and WebKit. Verify signed-out
  uploads are denied and erased media cannot be fetched.
- Account deletion only after the full release gate is approved.

Use the exact Worker status and regression results as evidence. A green
GitHub merge alone is not proof of live deployment. Free-tier operation is
subject to actual Cloudflare and Firebase quotas.

The R2 backend and client are not a verified live cutover. Real Worker
runtime performance/size-limit tests and deployment verification are still
required. Do not enable `PRODUCTION_MEDIA` or remove the existing Reels path
until these pass. Public playback is served through the Worker after checking
publication; deleting a post immediately revokes new playback requests, and
physical R2 cleanup is retried on the scheduled job.

## Consolidated release controls and quota protection

Regression restores historical, checksum-verified catalogue bytes from Git
when available; new or changed manifest entries are checked against R2.
Production image audits remain independent and mandatory. Do not repeat
the full staging deployment/audit solely to rerun a browser regression.

Optional direct public CDN: attach a custom hostname to **hatri-catalogue
only** (never the private MEDIA bucket). Configure public GET/HEAD CORS for
the Pages origin and cache immutable content-addressed paths under
`/catalogue/sha256/` and `/catalogue/thumb-v1/`. Set the GitHub Actions
repository variable `HATRI_CATALOGUE_CDN_ORIGIN` to that HTTPS origin.
The exact successful image deployment supplies its verified manifest to
Pages; publication checks actual bytes and CORS for both representative
original and thumbnail before using direct URLs. Clear the variable and
republish to return to the image Worker. Private media never uses the CDN.

After staged authenticated checks and live Worker configuration are
complete, the reviewed Pages workflow can select `cloudflare` using the
persistent GitHub Actions repository variable `HATRI_RELEASE_MODE`.
Without this variable the committed release mode is used. Publication
fails closed if the live status check fails, and the generated shell cache
changes with the selected mode. This does not automate destructive legacy
retirement or attest to browser/account tests. Only after the original
erasure prerequisites pass may the operator select `cloudflare-erasure`.

### Protected automatic backend release (after verified schema 0017)

The existing Publish Hatri Pages workflow first verifies successful tests on the
exact current main commit. Its `hatri-production-backend` environment must be
restricted to main; set `HATRI_AUTOMATIC_BACKEND=1` and store the dedicated
account-scoped Cloudflare Workers Scripts Edit + D1 Edit token as the environment
secret `HATRI_PRODUCTION_CLOUDFLARE_TOKEN`. Never put the token in repo files,
PR jobs, logs or chat. Keep existing production release mode and Worker flags.
Manually dispatch with `verify_backend` to validate the live baseline without
writing when there are no pending API changes. An absent token or an unknown
configuration fails closed when backend deployment is required.

To approve a future simple additive migration, add the new numbered SQL file
(0018 onward) and append its exact SHA-256 to `scripts/production-migrations.json`
as `{"file":"cloudflare/migrations/0018_example.sql","sha256":"<64 hex>"}`.
Only reviewed CREATE TABLE, nonunique CREATE INDEX and nullable ADD COLUMN
(with optional simple defaults) are allowed automatically. Data or trigger
changes, historical SQL, catalogue snapshot SQL and Firebase changes stay on
the verified manual route. CI stages only the approved files and uses the
separate `hatri_automated_migrations` ledger; it never applies historical SQL.
Do not mark a remotely applied manual migration as auto-approved retrospectively.

The Worker version is uploaded without changing traffic, inherited bindings
and runtime configuration are compared before activation, and live API/CORS/
Explore gates run again after deployment. A failure retains the previous Pages
release and rolls back the code when possible; additive D1 schema is retained,
not restored over concurrent user writes. If an unpublished Worker version is
left behind or external changes race with the workflow, stop and reconcile in
the Cloudflare dashboard before retrying. Manual verified recovery remains
available for exceptional operations. No iOS admission or erasure switches are
changed by this workflow.

## D1 daily usage

Migration 0018 stores a single aggregate UTC day and row counters per database.
The API uses these daily thresholds across all web, Android and iOS clients.

| Workload | Reads | Writes |
| --- | ---: | ---: |
| Production API | 3,300,000 | 60,000 |
| Staging API | 250,000 | 4,000 |
| Isolated iOS API | 250,000 | 4,000 |
| Allowance for imports, admin, cleanup and other work | 200,000 | 12,000 |
| Planning target | 4,000,000 | 80,000 |

The last allowance is a planning reserve. The rehearsal importer independently
limits new snapshots to one per UTC day and 10,000 estimated data/index writes.
Worker instances report batches after 512 reads or 16 writes. Cold starts,
concurrent requests, interrupted reporting and SQL outside the fetch handler
can make totals differ from Cloudflare. A failed report logs a fixed warning
without retrying user changes. A new UTC day restores normal admission.
Compare all three databases in D1 Row Metrics after deployment. Investigate
large differences using D1 query insights and check for hatri_usage_report_failed
or hatri_usage_check_failed in Worker logs. Do not replay a remote import to test.
