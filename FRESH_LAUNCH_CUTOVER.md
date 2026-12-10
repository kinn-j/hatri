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
4. Keep `PRODUCTION_KITCHEN_ERASURE` disabled until every account-linked
   service participates in deletion. Do not use the old pilot controls.
5. Keep `PRODUCTION_MEDIA` off until the existing Reels client is wired to
   the new API. Verify R2 upload with an actual browser, trusted MP4/MOV/WebM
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
`PRODUCTION_ACTIVITY=1` on the
Worker. Verify the status endpoint again. Test authenticated requests with a
test account; never paste an ID token into a chat, public issue or repository.

Publish the reviewed website release with the static
`hatri-kitchen-backend`, `hatri-discussions-backend`, and
`hatri-activity-backend` meta values set to
`d1-v1`. Do not use query parameters to select a production database. Once
the D1 routes are selected they do not fall back to Firebase for writes.
Prevent stale cached clients from writing to the old Firestore collections
by publishing reviewed lockdown rules as part of cutover, not before the
replacement is verified. Keep Authentication available.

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
- Account deletion only after the full release gate is approved.

Use the exact Worker status and regression results as evidence. A green
GitHub merge alone is not proof of live deployment. Free-tier operation is
subject to actual Cloudflare and Firebase quotas.

The R2 backend is not the completed media cutover. The UI adapter, real Worker
runtime performance/size-limit tests and deployment verification are still
required. Do not enable `PRODUCTION_MEDIA` or remove the existing Reels path
until these pass. Public playback is served through the Worker after checking
publication; deleting a post immediately revokes new playback requests, and
physical R2 cleanup is retried on the scheduled job.
