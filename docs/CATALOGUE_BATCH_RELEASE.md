# Hatri catalogue batch releases

A list of dish names starts one batch. The release uses the ordinary catalogue
pull request and the existing **Regression tests** and **Publish Hatri Pages**
workflows. Name selection, bilingual recipe preparation and photo generation
happen before CI. GitHub Actions verifies and publishes the resulting change
after merge.

## One-time access

- In the execution environment that will prepare recipes, configure a Cloudflare
  R2 S3 Object Read & Write credential scoped to the existing
  **hatri-catalogue** bucket. Use a local AWS profile or managed secret
  injection. Set the profile name with `AWS_PROFILE` if needed and set
  `HATRI_R2_ENDPOINT` to that account's R2 S3 endpoint. Install Python 3.11+,
  Pillow, and AWS CLI v2 with conditional `put-object --if-none-match` support.
- For GitHub Actions, configure a separate **Object Read only** credential for
  **hatri-catalogue** as repository secrets
  `HATRI_R2_FIXTURE_ACCESS_KEY_ID` and `HATRI_R2_FIXTURE_SECRET_ACCESS_KEY`.
  The fixture restore uses the existing `HATRI_R2_ENDPOINT` secret. These
  credentials are passed only to the fixture restore step. The existing
  production release retains its separate write credentials. Keep all
  credential values out of Git, PR text, and chat.

## Each batch

1. Start from current `origin/main` and check every name against the full
   catalogue. Complete the English and offline Hindi recipe, measured
   ingredients, pantry IDs, tags, diet, cooking directions and both workbook
   tabs. Review units, method, doneness, and the actual cooking test. If a
   recipe has yet to be cooked, track that verification before releasing it.
2. Generate a dedicated, accurate WebP photo for each dish. Stage photos
   outside the checkout under their intended paths. An example staging
   directory has `images/example-dish.webp` and
   `images/ingredients/example-ingredient.webp`. From the checkout, run:

   ```sh
   python scripts/catalogue_photo_intake.py --source-dir /path/to/staged \
     images/example-dish.webp images/ingredients/example-ingredient.webp
   ```

   The command validates the batch, conditionally creates the immutable R2
   objects, independently downloads and checks each object's SHA-256 and size,
   then adds the verified rows to `cloudflare/catalogue-archive.json`. Retry
   the same command after a partial upload. A conflicting existing path stops
   the batch and leaves the archive unchanged.
3. Wire the real recipe slug in `images/photos.json`, any new ingredient
   mapping in `ingredient-images.js`, and the matching workbook image fields.
   Advance the numeric service-worker version when changing the offline shell.
   Commit catalogue source, mappings, workbook and archive metadata. CI
   restores photo bytes from the audited Git snapshot or from R2, including new
   objects whose paths are still unknown to the live Worker. Photo binaries
   stay outside Git.
4. Run the checks in `AGENTS.md` and open a PR. Require the aggregate
   regression check on the current base and any repository-required review before
   merging. GitHub Actions verifies the exact merged commit, generates and
   audits the R2 variants, then publishes Pages. A batch limited to catalogue
   content and image mappings uses this path automatically. Changes to the
   production API or database retain their existing separate deployment gates.
5. Confirm a successful `publish` job for the exact merged commit. On the
   live site, find each new dish in Cook search, open the full recipe, verify
   the Hindi view, and confirm the browse and detail photos load. If publication
   fails, diagnose the failed gate on the exact release before reporting a dish
   as live.

The D1 catalogue used for exact Explore recipe tags is versioned separately.
If the new dishes also need to be taggable there, prepare and verify the
matching D1 snapshot under the
[catalogue migration runbook](archive/MIGRATION_HISTORY.md#cloudflare-migration). The Pages release
does not change the active D1 snapshot.
