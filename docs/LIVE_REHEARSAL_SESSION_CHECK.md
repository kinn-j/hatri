# Live rehearsal session security gate

This is an operator-only check, not a production migration or a CI credential job. Keep primary mode read or off; leave the Firebase marker absent and all primary fences closed. Use only a disposable, explicitly authorized test identity with an empty rehearsal table. Do not use the owner's account. Existing backups are not accessed.

Use Node 20 or newer on a trusted local computer with the repository checked out. Do not run this in CI or paste tokens into chat, issues, online terminals or logs.

1. Save the original pilot allowlist UID privately. Temporarily allowlist the disposable account in the Worker and deploy. Sign in as that account on the published Hatri origin, with both privatePreferencesPilot=1 and privatePrimaryRehearsal=1 query flags.
2. In browser developer tools, use Network and click Check D1 account and storage (read-only). Inspect the GET /private/rehearsal request's Authorization header locally. Copy only the ID token (without the Bearer prefix). Do not export a HAR or use Copy as cURL. Treat this credential as a secret.
3. In a local Bash terminal with tracing off, read the token without echo, then run the baseline probe:

```bash
set +x
read -rs -p 'Test ID token: ' HATRI_TEST_TOKEN; printf '\n'
printf '%s' "$HATRI_TEST_TOKEN" | node scripts/verify-live-rehearsal.cjs allowed
```

The baseline must pass before changing account status. Keep this same unexpired token in the shell variable; do not refresh it. The script uses only GET, a fixed HTTPS endpoint, a bounded timeout, and prints no response bodies or credentials.

4. Disable the disposable account in Firebase Authentication. Run:

```bash
printf '%s' "$HATRI_TEST_TOKEN" | node scripts/verify-live-rehearsal.cjs disabled
```

The browser may log out; this direct request still uses the previously issued token. A pass requires the Worker's verified-account denial, not just a browser logout or an expired JWT. If it fails, stop and investigate before migration. Re-enable the disposable account regardless of the outcome.

5. Sign in freshly as the disposable account and repeat steps 2–3 with a new token. Using trusted Firebase Admin SDK access to the Hatri project, revoke refresh tokens for that disposable UID only (revokeRefreshTokens). Ensure the revocation timestamp is later than the token's auth_time. Without refreshing the token, run:

```bash
printf '%s' "$HATRI_TEST_TOKEN" | node scripts/verify-live-rehearsal.cjs revoked
unset HATRI_TEST_TOKEN
```

If authorized Admin SDK access is unavailable, mark the revoked-token test pending; do not bypass the gate. A generic failure is not a pass.

6. Restore the original Worker allowlist and deploy, even if a test fails. Sign in freshly with the disposable account to verify recovery if needed before restoring the allowlist. Clear the token from the clipboard, close the temporary terminal and browser session, and verify the original account's backup parity using the existing read-only UI. Never change the owner's account status.

The separate forbidden probe can be used on a non-allowlisted test identity; the expected HTTP 403 forbidden is distinct from the verified-account denial. Existing successful isolation evidence need not be repeated unnecessarily.

Record only PASS/FAIL and which gate was exercised. Do not record tokens, response bodies, UIDs or kitchen data. Passing this check does not prove primary seed, offline sync, rollback or production rollout readiness. Follow PRIMARY_PILOT_RUNBOOK.md for those gates.
