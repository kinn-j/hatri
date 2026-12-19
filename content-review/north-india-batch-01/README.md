# North India batch 01 — review only

This branch now contains 20 bilingual measured recipe drafts in `recipes.json` and the candidate tracker with aliases and distinguishing methods. It deliberately does not modify the live catalog.

## Checks performed
- 20 distinct English draft names.
- Every record has equally sized English/Hindi measured ingredient arrays and method arrays.
- All 20 names and tracker aliases, normalized for case, spacing, punctuation and regional prefixes, returned zero exact matches against the 1,096 titles (English and Hindi) in main's `hindi-catalog.js` at the time of review.
- The title check is not a semantic recipe deduplication guarantee. Compare all source catalogs, special packs, core ingredients and methods before release.

## Blocking publication
- The 20 generated WebP files exist in the local draft package but are not committed on this branch. Review food authenticity and visual accuracy before upload.
- Map every measured ingredient to the actual selectable pantry IDs; do not substitute flour for fresh produce or split pulses for whole ones. Add missing ingredient pictures and translations.
- Finalize semantic deduplication, master Excel tracker, photo paths and live catalog registration.
- Run `npm run test:preflight`, `npm test` and applicable browser checks. These have not been run on the proposed live integration because this environment cannot clone the repository.

Do not merge this branch as a completed recipe expansion. No recipe is live as a result of this draft.

## Archive note
This document describes the original draft, not current release status. The 20 recipe records now have canonical catalogue photo mappings in the R2 archive manifest; the old draft photo files are no longer needed in the working tree. Retrieve the original review renditions from commit `5e3135764b8b8edb1bb86144054c96b0cbca3861` if needed. Candidate trackers and recipe records remain preserved for editorial provenance; future additions must follow the current catalogue batch release guide.
