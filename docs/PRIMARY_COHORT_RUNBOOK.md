# Staged primary cohort and re-migration

**Do not enable cohort mode merely because this PR merges.** The current pilot remains unchanged by default. The existing global pilot UID, epoch, mode, backup, rehearsal, freeze and fence stay in place. Migration 0006 is additive and creates no enrollment or fence, changes no current row, and runs no rearm command.

## Deployment order
1. Require green mandatory pre- and post-merge checks. Verify the v142 shell can still communicate with the old Worker. Apply 0006 once to hatri-db (after 0004/0005); verify current pilot revision and fence are unchanged. Deploy the merged Worker with existing variables; leave PRIVATE_PRIMARY_COHORT unset/off. Verify the existing pilot, including a read and a harmless synchronized change.
2. Only after the old pilot is verified, use a disposable account for a separate cohort rehearsal. Enable PRIVATE_PRIMARY_COHORT=1 explicitly; this adds a per-request indexed enrollment lookup. The existing legacy pilot is still allowed if not enrolled. Keep the global legacy UID/epoch unchanged; never repoint that legacy epoch to a rearmed account. Global mode is a master stop for writes; enrolled accounts have their own read/write mode and unique epoch. The existing 500-operation daily budget remains shared; not suitable for unrestricted rollout.
3. Choose a fresh, valid ASCII epoch (16–80 letters, digits, hyphens, underscores) distinct from all existing epochs including the legacy epoch. With the disposable account synchronized and backed up, insert a read-mode enrollment by exact UID and epoch before opening a fence. Follow PRIMARY_PILOT_RUNBOOK.md for the admin-created frozen Firestore marker, published rules, stale Firebase write denial and unrelated account checks. Open the new epoch fence only after preflight, then set that enrollment to write. Use the published v142 client and explicit seed control. Old clients lacking the epoch header are denied for enrolled accounts. Test cross-account isolation, normal URL, independent device edits, offline reload and reconnect, and stale header rejection. No mass enrollment.
4. To stop one enrolled account without stopping the legacy pilot, first quiesce all devices, set that enrollment to read, then terminally close its fence. Recovery requires effective read mode and a closed fence. For the legacy pilot, global mode must be read before closing its fence. Use the existing recovery script and independently verify rollback parity. Do not remove the Firebase marker until every journal is reconciled.

## Closed-epoch rearm (operator only, after live recovery)
The database cannot verify Firebase parity or local device journals. **Do not execute a rearm unless the prior recovery is independently verified, all device journals reconciled, the old epoch closed, and the operator has explicitly authorized re-migration.** Retain a private verified export of the closed row and a recovery receipt. Reconcile/clear only the old account journal per the original runbook; never clear all browser storage. If a device is unavailable, stop.

Use an exact old UID, old epoch, final revision and a never-used new epoch. For an already enrolled account its enrollment must be read. The following is a template, not a command to paste with placeholders:

```sql
INSERT INTO hatri_primary_rearm(uid,old_epoch,old_revision,new_epoch)
VALUES('<uid>','<closed-epoch>',<verified-final-revision>,'<fresh-epoch>');
```

One SQLite statement atomically copies the closed final snapshot to hatri_primary_archive, removes only that exact row from the active table, and creates/updates enrollment in read mode. A failed trigger aborts the statement; it does not change Firestore or open any fence. The old fence remains permanently closed. Verify the archived row metadata and final revision, new enrollment, and absence of an active row before proceeding. Archive retains only the final snapshot per epoch, not each historical revision. Never publish payloads or UIDs.

For a new migration, keep the old legacy Worker epoch unchanged, enable cohort mode only after the new Worker and epoch-aware client are verified, and follow the same preflight/marker/fence/seed sequence. New epoch seed starts at revision 1. Stale clients with the previous epoch are rejected; headerless old clients cannot access an enrolled account. The client retries exactly once only after the explicit epoch-required challenge; it never repeats a failed network write as part of negotiation. Existing legacy client/Worker combinations remain compatible before enrollment.

## Still required before general rollout
Live disposable-account cohort/rearm and rollback tests, verified recovery of the original pilot, device journal reconciliation, account deletion/retention policy (including archived data and enrollment receipts), operator automation and capacity audit. Current budget is 500 admitted primary operations per UTC day globally, not a cap on all provider usage. Keep existing free-tier plans. No automatic enrollment, automatic rollback, paid service, or Firebase deletion.
