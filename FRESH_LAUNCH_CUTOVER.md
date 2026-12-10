# Fresh-launch cutover: essential deployment checklist

This runbook is for a new launch; no legacy Firestore account or community data
needs to be imported. Keep the existing recipe catalogue, offline bundle and
image assets intact. Do not delete the existing Firebase project: Google and
anonymous sign-in still use Firebase Authentication.

## Database and Worker (no client switch yet)

1. In the existing Hatri D1 database, apply the repository migrations in order,
   including `0007_fresh_launch_kitchens.sql`,
   `0008_kitchen_erasure.sql`, and `0009_discussions.sql`.
   Use the configured production database, not a newly created database.
2. Deploy the reviewed `cloudflare/worker.mjs` to the existing Hatri API
   Worker with its D1 binding and Firebase public web API key.
3. Open https://hatri-api.kinjangid09.workers.dev/launch/status.
   Confirm HTTP 200 and `schema.kitchen=true`, `schema.discussions=true`.
   This is a schema-existence check, not an authenticated integration test.
   If either is false or the route is unavailable, do not switch the frontend.
4. Keep `PRODUCTION_KITCHEN_ERASURE` disabled until every account-linked
   service participates in deletion. Do not use the old pilot controls.
5. Confirm the remaining community media and activity replacements, moderation
   and their account-erasure paths are ready before disabling legacy features.

## Coordinated production release

After all required backend work and preflight checks pass, configure
`PRODUCTION_KITCHEN_MODE=write` and `PRODUCTION_DISCUSSIONS=1` on the
Worker. Verify the status endpoint again. Test authenticated requests with a
test account; never paste an ID token into a chat, public issue or repository.

Publish the reviewed website release with the static
`hatri-kitchen-backend` and `hatri-discussions-backend` meta values set to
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
- Account deletion only after the full release gate is approved.

Use the exact Worker status and regression results as evidence. A green
GitHub merge alone is not proof of live deployment. Free-tier operation is
subject to actual Cloudflare and Firebase quotas.
