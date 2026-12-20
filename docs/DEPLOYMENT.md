# Publish Hatri

Run `npm ci` and `npm run build`. The build produces a static site in `dist/`
with a local Firebase browser bundle, a script hash policy, and the runtime
assets. Use a fresh or empty destination when repeating the build. To use another
directory, run `npm run build -- PATH`.

Publish the resulting folder on a static HTTPS host. Set the publish directory
to `dist` on Netlify or Cloudflare Pages. On GitHub Pages, select **GitHub
Actions** in repository Pages settings. A successful regression on the exact
current main commit automatically starts **Publish Hatri Pages**. The workflow
reuses an audited live image revision when its build inputs are unchanged;
otherwise it deploys and audits the catalogue before publishing. When retained
verified variant metadata is available and the encoder is unchanged, only new
or changed originals need encoding; all image paths are audited on deployment.
For recovery, manually run **Publish Hatri Pages** on main (optional
`force_images`). Image delivery is validated by the **Regression tests** workflow (dry-run, no deployment).
The private API Worker and D1 bindings remain operator-managed: if backend,
migration or Firebase configuration changed since the last successful Pages
publication, deploy and verify those changes separately, then manually run
**Publish Hatri Pages** with `backend_verified` selected. Never select this
without the corresponding deployment and live verification. The app supports project-site
subdirectories. The repository also
contains backend code, tests, documentation, and a historical app test fixture.

See [Firebase setup](AUTH_SETUP.md) for the required backend configuration and
the Reels migration. Deploy and verify Firebase before publishing a website
release that requires new backend behavior.

For a batch of new dishes and photos, follow the [catalogue batch release flow](CATALOGUE_BATCH_RELEASE.md).

## Local smoke test

Serve the built site on loopback.

```sh
python -m http.server 8000 --bind 127.0.0.1 --directory dist
```

Open http://127.0.0.1:8000. Cook, Table, and offline caching work locally. The
app connects sign-in and cloud features to Firebase emulators on localhost.
Use the emulator checks in [AUTH_SETUP.md](AUTH_SETUP.md) for local integration
coverage. Google OAuth and signed Google Cloud Storage transfer use staging or
production services with matching project configuration.

## Install on a device

On Android, use **Install app** or **Add to Home screen** in Chrome. On iOS, use
Safari **Share → Add to Home Screen**. Verify standalone display, update from
the prior release, and offline navigation on both devices.

## Activate hatri.app
Do not change Pages' custom domain until the new-origin-aware frontend is published
and the production API has been separately deployed and verified with unchanged
D1/R2 bindings, secrets, flags and cron settings. Keep the workers.dev endpoints;
this release does not move images, data or the API itself.

1. In Firebase project hatri-5b44d → Authentication → Settings → Authorized
   domains, add `hatri.app` and `www.hatri.app`. Retain the old domains and
   Firebase authDomain. Review any configured App Check reCAPTCHA host restrictions
   and Google API key HTTP referrer restrictions; add the new host if applicable.
2. Deploy the reviewed Worker using the existing production configuration (do not
   replace it with the example TOML). Run `npm run launch:check -- cloudflare`
   and `node scripts/check-explore-release.cjs`. Verify CORS preflights return
   204 with the requesting exact origin for auth/check, private/kitchen,
   private/activity, community/comments, community/explore and community/reels.
   No data or schema changes are required. Run the verified Pages publication
   with backend_verified only after the Worker passes the live checks.
3. Before redirecting the old app, synchronize signed-in kitchens or export any
   unsynced/guest-only state with the existing backup tools. Browser storage
   and installed PWAs are origin-specific; sign in again on the new domain.
4. Verify hatri.app at the GitHub account Pages settings using the TXT record
   that GitHub supplies. In repository Settings → Pages, set Custom domain
   to hatri.app. The Actions publishing source does not require a CNAME file.
5. In Cloudflare DNS, use DNS-only (grey cloud) records: four apex A records
   pointing to 185.199.108.153, 185.199.109.153, 185.199.110.153 and
   185.199.111.153; optionally GitHub's published IPv6 addresses. Add a
   DNS-only www CNAME to kinn-j.github.io. Do not use wildcard DNS or remove
   unrelated verification, email or service records. Wait for GitHub's DNS
   validation and certificate issuance, then enable Enforce HTTPS. .app
   requires working HTTPS; don't announce the domain before the certificate
   is valid. See https://docs.github.com/en/pages/configuring-a-custom-domain-for-your-github-pages-site/managing-a-custom-domain-for-your-github-pages-site.
6. Check https://hatri.app/, privacy.html and its delete-account anchor, www
   redirect, installed PWA, public catalogue/images, Google sign-in, pantry and
   saved recipes on a second browser, comments, Explore and Table. Sign out and
   confirm no private state leaks. If the domain fails, remove the repository
   custom domain and troubleshoot DNS/HTTPS while retaining the old Pages
   release; do not erase D1 or R2.

## Discussion profile rollout
Existing comments remain anonymous. The new UI can be deployed against the previous Worker, with public profile opt-in disabled. For public profile photos, apply migration 0015_discussion_public_profiles.sql once through the recorded D1 migration procedure, then deploy the reviewed Worker with its existing bindings. Verify GET /community/comments?recipe=Dal returns profileSharing:true. Verify a consented new post from a second signed-out browser; never backfill prior comments. Follow the existing exact-main release gate and rollback policy. The frontend only offers public identity when the API reports capability.

The automatic Pages planner exempts only the reviewed image Worker and its manifests from the private backend gate; catalogue SQL and new Cloudflare catalogue modules require separately verified backend deployment. Admin Studio runs its owner-authorization, editorial and moderation tests before provisioning or deploying production resources.
