# Primary pilot activation and rollback (operator checklist)

**Do not activate on merge alone.** Firebase remains authoritative until the live checks below pass. This is a one-account pilot, not a general rollout. No paid service is required by this code; quota dashboards are still mandatory.

## 1. Preflight, while Firebase is authoritative

- Confirm all mandatory pre- and post-merge CI jobs are green. Confirm the GitHub Pages shell is v140. Keep the current Firebase preferences and verified D1 backup; keep the rehearsal tombstone.
- Ensure the dedicated test UID is correct (never paste it into a public issue or chat). Verify other accounts are denied. Live session revocation/disabled-account testing must use only the dedicated test identity and be explicitly authorized. A revoked/disabled token must not get a successful rehearsal/primary read; verify the existing rehearsal GET shows denial, not simply the already-deleted response. Restore the test account's access with a fresh sign-in. Do not alter the owner's account.
- Apply the additive migrations 0004 and 0005 in order to hatri-db, inspect schema, and verify no primary rows or open fence entries exist for this pilot. Do not remove any existing table. Deploy the merged Worker with primary mode unset, preserving existing secrets, catalogue pin, backup and rehearsal configuration. Verify health and disabled primary endpoint.
- Publish merged Firestore rules (no marker yet). Verify ordinary signed-in preferences writes and unrelated accounts still work. All devices must upgrade and sync pending Firebase edits; close old tabs and stop automatic backup. Record private baseline, backup revision and catalogue status. Never publish a payload or UID.
- Choose a fresh operator-controlled epoch (16–80 ASCII letters, digits, hyphens or underscores). Set PRIVATE_PRIMARY_EPOCH and PRIVATE_PRIMARY_MODE=read. Do not create an open fence or seed yet. Create the owner-only Firestore marker at users/{testUid}/storageControl/primary with exactly mode:string=frozen and epoch:string=<epoch>. The marker blocks all old client writes and deletions. Check a stale client is denied, an unrelated account is unaffected. Keep the marker if any check fails.

## 2. Controlled seed and live testing

- Once the preflight succeeds, insert a fence row for that epoch using D1 console. Use actual epoch, not the literal placeholder. No reopening after closure.

```sql
INSERT INTO hatri_primary_write_fence(epoch,state) VALUES('<epoch>','open');
```

- Change Worker PRIVATE_PRIMARY_MODE to write. Sign in freshly with the dedicated account on the published origin, using ?privatePrimaryPilot=1. In Profile use Initialise D1 from frozen Firebase. Confirm D1 revision 1. Do not submit a local snapshot as seed. Verify the original pantry, saved recipes, cart, Table, filters and ratings, including normal URL without the flag. Reconcile any unexpected local edits before continuing.
- Modify one harmless preference, sync, verify from another device. Disconnect first device, modify another preference, close/reopen offline, ensure pending edit is present. Make an independent edit on second device, reconnect first and verify both edits, latest revision and unchanged Firebase source. Test a separate same-browser tab is blocked, a different account is denied, and sign-out hides visible kitchen. Check quota usage. No mass migration, no account deletion.
- Daily budget is 500 admitted primary API operations globally across this pilot, shared across Worker instances, resets at UTC midnight. A sync may need GET+PUT; denied requests, budget bookkeeping, lock/account checks and other app routes are not capped by this budget. Monitor Worker, D1 and Firebase dashboards. Avoid repeated refreshes. Keep existing free-tier plans.

## 3. Rollback / recovery rehearsal (closing is terminal)

- Before closing, stop new edits and sync every known device; verify no pending journals, including any old Firebase clients. If a device is offline or has pending edits, do not proceed with unlocking. Record the verified final revision. On emergency rollback preserve unsynced data locally and keep marker until reviewed.
- Switch Worker to read mode and deploy; then **close the D1 epoch**. The SQL triggers reject late INSERT/UPDATE from older Worker code, including requests that already passed an application gate. Never delete/reopen the fence.

```sql
UPDATE hatri_primary_write_fence SET state='closed'
WHERE epoch='<epoch>' AND state='open';
SELECT state FROM hatri_primary_write_fence WHERE epoch='<epoch>';
```

- Confirm state is closed, revision stable, and no successful mutation. Read-only recovery comparison in Profile (same pilot URL, fresh sign-in) must return revision and match/mismatch. If source differs, keep Firebase marker in place. Export exactly one verified closed D1 row locally in a private JSON object (uid, epoch, revision as integer, payload as JSON string, state as string). Do not share or commit it. In D1 console, scope the query to the exact UID and epoch:

```sql
SELECT p.uid,p.epoch,p.revision,p.payload,f.state
FROM hatri_primary_preferences p
JOIN hatri_primary_write_fence f ON f.epoch=p.epoch
WHERE p.uid='<testUid>' AND p.epoch='<epoch>' AND f.state='closed';
```

- Trusted operator on a local checkout of the merged repo: install the existing functions dependencies, configure your own Google Application Default Credentials with permitted access to the Hatri project. Do not upload credentials, payload or hashes to GitHub. If the operator cannot establish this access, stop; don't bypass security rules. The command does not access Cloudflare, so the operator must verify the export against the closed live row. The tool only targets hatri-5b44d and the specified UID and frozen epoch; it defaults to dry-run. Example (replace placeholders):

```sh
node scripts/primary-recovery.cjs --row private-row.json --uid <testUid> --epoch <epoch> --revision <finalRevision>
```

- Review both printed digests and matchesBefore. If a copy is required, repeat with --apply --expect-source <sourceDigest> --expect-target <targetDigest>. It transactionally checks the current Firebase marker and source fingerprint, then writes only the verified candidate plus updatedAt. No automatic marker removal. Run dry-run again and independently use Profile Verify rollback parity (read-only). A match alone does not prove all devices synced; resolve every pending journal before unlocking.
- Only after all device journals are reconciled, parity matches, final revision is stable, and the operator explicitly approves rollback: keep the epoch closed, disable primary Worker mode and remove the Firebase marker using trusted admin. Existing cached primary clients intentionally block fallback; retain/export any pending journal, then clear **only that account's** primary journal after confirming its contents are reconciled, reload and verify Firebase on each device. Never clear all browser storage to resolve a mismatch. Preserve closed D1 row/fence and backup per retention review. Do not reuse this epoch.
- Account deletion lifecycle, global provider quota limits, recovery of unreviewed local edits, and rollout to other accounts remain separate work. No automated unlock, no automatic rollback, no automatic delete.
