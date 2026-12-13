# Working on Hatri

Read [the Hatri rule book](HATRI_RULEBOOK.md) before making any code change. Check the affected behavior against its rules and run the relevant regression tests before submitting a change. When a product rule changes, update the rule book and its regression coverage together.

## Regression gate

Before submitting a PR, inspect all existing tests that cover the affected UI or release behavior. Update changed product expectations together with the rule book; do not relax unrelated checks. Reuse the configured pagination batch in pagination tests and the explicit mobile column contract in layout tests. Do not hardcode a specific service-worker release name in feature tests. If changing an offline shell asset, increment only the numeric version in `const CACHE = 'hatri-vNNN-catalogue-delivery';` (the suffix is required by the release build and preflight gate; do not rename it) and run `HATRI_BASE_REF=origin/main node --test tests/static-regression.cjs` against an up-to-date base.

Run `npm ci`, `npm run build`, `npm test`, and `npm run test:webkit` (install Playwright Chromium and WebKit first). Run Firebase checks when required by the workflow. If the editing environment cannot execute the suite, explicitly report it and use GitHub Actions as the gate; do not claim the PR is tested or ready before its checks pass. Fix the actual failing assertion or implementation on the same PR, preserve the full catalog and the initial DOM performance budget, and never bypass required checks. For hidden photo fallback tests, wait for attachment/hidden state rather than visibility and assert the visible fallback separately.
