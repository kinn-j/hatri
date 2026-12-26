# Hatri organic discovery

The production Pages workflow generates discovery from the successful **exact main** regression artifact, never from an unverified database export. Missing/expired artifacts fail the release; re-run the required exact-main push regression using the existing workflow recovery process rather than skipping validation.

- /discover/: ingredient-first discovery, with links into the shared app.
- /ingredients/: common ingredient combinations. A public page indicates recipes that use those ingredients, not recipes guaranteed ready.
- /ideas/: recurring cooking situations and regional recipe discovery.
- /recipes/ and /hi/recipes/: complete measured catalogue content, canonical links, bilingual alternates, Recipe structured data and consent-only aggregate analytics. Initially only 50 quality-qualified recipe pairs are submitted in the sitemap; other recipe pages are accessible for sharing but noindex. Increase the cohort only after reviewing Search Console coverage and quality.
- Save on Pinterest links are explicit user actions, not automatic posts; pin destinations and photo metadata are generated from the verified catalogue.

## Native link activation

Web fallback is always available. Android and iOS incoming links use the shared route parser and existing recipe/ingredient UI. No private state is embedded in public links. The installed app must be updated to a build containing these adapters.

1. In Google Play Console, copy the SHA-256 **app signing** certificate fingerprint (not the upload certificate). Set the repository Actions variable HATRI_ANDROID_APP_LINK_SHA256 to that value. Multiple verified certificates can be comma-separated. No fingerprint is needed to publish the website.
2. In Apple Developer, enable Associated Domains for app.hatri.mobile, regenerate the distribution profile, and add the entitlement com.apple.developer.associated-domains with applinks:hatri.app in a reviewed signed release change. Set Actions variable HATRI_IOS_APP_LINK_TEAM to the verified ten-character Apple Team ID only after the capability/profile is ready. Do not enable this by guessing a team or modifying the signing gate.
3. After the exact-main verified Pages deployment, check HTTPS https://hatri.app/.well-known/assetlinks.json and https://hatri.app/.well-known/apple-app-site-association return 200, JSON and no redirect. Verify that the actual store-signed Android and iOS builds open a public recipe URL on a second device, from a browser or message, on cold and warm launches. Do not declare system linking live until those tests pass. Unsupported routes remain in the browser.
4. Submit the refreshed sitemap to Search Console. Review indexed URL count, impressions, clicks, queries and recipe rich-result eligibility; rankings are not guaranteed. GA4 web measurements are opt-in and aggregate; use Search Console for individual search performance. Native analytics is not activated.

No passwords, certificate private keys or Apple signing secrets belong in Git.
