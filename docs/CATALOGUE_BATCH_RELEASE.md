# Hatri catalogue batch releases

**Preferred:** [Admin Studio](HATRI_ADMIN.md#current-studio-workflow-preferred) accepts the same format-1 batch and photos. Click Import & publish to start one automatic checked release; for existing recipe changes use Save & publish. No routine draft selection, release ID, GitHub PR or local AWS CLI is needed after the [one-time setup](HATRI_ADMIN.md#one-time-automatic-publishing-setup). The setup below is only for the direct local recovery route.

## One-time workstation setup

Run from the Hatri checkout on the user's computer. Install Node/npm, Python
3.11+, Git, authenticated GitHub CLI (`gh auth status`), AWS CLI v2 supporting
conditional `put-object --if-none-match`. Run `npm ci` and
`npx playwright install chromium` once after dependency updates. Install
`python -m pip install Pillow openpyxl` once. Configure a **bucket-scoped
hatri-catalogue R2 Object Read & Write** local AWS profile and its
`HATRI_R2_ENDPOINT` (HTTPS S3 endpoint). Use the environment or the AWS
credential store, not Git or chat. Existing CI read-only fixture secrets and
production release credentials remain unchanged.

## Each batch: one intake, one command, one PR

1. Start with a clean checkout of main: `git switch main` and
   `git pull --ff-only origin main`. Export the inventory once:
   `python scripts/publish-recipe-batch.py --inventory ../hatri-batch-inventory.json`.
   Pick a new inventory output filename if the old one exists. This is the
   actual complete runtime catalogue, with Hindi names, aliases, ingredient
   IDs, photos and category/region IDs. Search it locally; check alternate
   spellings and semantic duplicates before generating unique authentic images.
2. Prepare one folder **outside Git**, with `batch.json` and
   `images/<dish-slug>.webp` files. For new pantry IDs only, include
   `images/ingredients/hatri-<id>.webp`. Generate 300px or larger authentic
   photos; no duplicate bytes, upscales, placeholders or different dishes.
3. Use **one** command (no preliminary dry run needed; --submit validates):
   
   ```powershell
   python scripts/publish-recipe-batch.py "C:\HatriBatches\my-batch" --submit
   ```
   
   If the owner authorizes unattended merge and publication, use
   `--publish` **instead of** `--submit`. It waits for the exact PR
   regression and all checks, refuses a stale main, merges normally without
   admin bypass, waits for the exact merged main regression and existing
   Pages publication, checks English/Hindi recipe contents and decoded
   browse/detail photos at hatri.app, and returns to updated main. Keep the
   owner-required branch protection and reviews enabled. The process can
   wait unattended: the assistant need not monitor Actions continuously.
   
   Without either flag the command is a dry run and restores all changes
   without uploading or creating a PR. When merging manually, verify using:
   
   ```powershell
   python scripts/publish-recipe-batch.py "C:\HatriBatches\my-batch" --verify-live 123
   ```
   
   Replace 123 with the actual merged PR number. Do not run extra workflows
   unless recovering a specific failed gate. Full CI and all existing
   regression tests remain mandatory. The release gate, not the AI, sets the
   minimum production waiting time.

## Batch format 1

Example only (illustrative, **not** a reviewed release; replace every field
with the actual reviewed recipe, not an invented cooking test). Use UTF-8
JSON. `categories`, `groups` and `regions` must be in the same order as
Hatri's runtime. The command reports any classification mismatch instead of
silently altering it. Each recipe must have exactly one reviewed `categories` entry and one matching `groups` entry. `course` is the independent primary whole-meal role; extra region filter tags may be specified as `extraRegions`. The internal Coffee ID includes tea as well as coffee. Main group is explicitly reviewed. For optional ingredients
include the word “optional” in the English measured line and an accurate Hindi
equivalent. One measured line per canonical pantry ID; salt and water are
always available. Use identical existing translations for identical English
phrases. Existing aliases are matched mechanically, but semantic aliases and
food accuracy still need editorial review.

```json
{
  "format": 1,
  "batchId": "example-20261219",
  "ingredients": [],
  "recipes": [{
    "name": "Example dish (replace)",
    "nameHi": "उदाहरण व्यंजन",
    "aliases": [],
    "course": "Main",
    "categories": ["Main"],
    "groups": ["Dry"],
    "region": "Everyday",
    "regions": ["Pan-Indian"],
    "diet": "vegetarian",
    "prep": 5,
    "cook": 10,
    "soak": 0,
    "serves": 2,
    "ingredients": [
      {"id": "potato", "optional": false, "en": "2 potatoes", "hi": "2 आलू"},
      {"id": "salt", "optional": false, "en": "Salt to taste", "hi": "स्वादानुसार नमक"}
    ],
    "steps": ["Replace with reviewed steps.", "Include doneness cues."],
    "stepsHi": ["समीक्षित निर्देश लिखें।", "पकने की पहचान शामिल करें।"],
    "source": "Replace with the actual recipe source",
    "review": "Replace with real cooking verification"
  }]
}
```

Optional new ingredient shape: `{"id":"uniqueid","name":"English pantry label","nameHi":"हिंदी नाम","group":"existing internal pantry group"}`.
Use actual existing group values from the inventory, never create arbitrary
taxonomies. Each new ingredient must be used by a recipe and supplied with a
dedicated photo. Only add genuinely new ingredients; raw purchases, not
preparation states. Optional recipe fields: `occasion`, `season` (the curated
Winter collection needs its own review), `appliances`, `origin`,
`extraRegions`, `soakIngredient`. Document actual tested
cooking verification as `cooked: ...` or a matching independently tested
recipe source as `tested-source: ...`; do not falsely claim a cooking test.
Keep unverified recipes in draft. Up to 100 recipes per batch. Each recipe
gets its exact canonical slug as image filename, e.g. `images/example-dish.webp`.
Editing existing dishes, replacing existing image paths, and ambiguous
Air Fryer-prefixed identities require separate reviewed changes.

## What the publisher does and does not do

- Checks actual current runtime names, Hindi titles, aliases and slugs. Rejects
  unknown canonical ingredient IDs, duplicate dedicated photos, missing Hindi
  details and nonmatching diet/category/subcategory/region/readiness.
- Appends to the existing consolidated source and Hindi records, preserving
  existing recipes. Updates the photo mapping, both dated Excel tables and
  offline cache version; does not create a JS file for each batch.
- Freezes and validates original WebPs, uploads **only** the new originals to
  the existing R2 bucket under immutable hash keys with four concurrent
  transfers; independently downloads/checks every byte and writes archive
  rows only after all succeed. Does not put photo binaries in Git.
- Opens a single ordinary content PR. The existing **Regression tests** and
  **Publish Hatri Pages** workflows verify and deploy the exact merged commit
  automatically, including audited thumbnail/detail variants. No new
  workflow, backend deployment, Firebase write or user-data mutation.
- A failure before commit restores the original local content files; already
  uploaded immutable objects can be reused on retry. Resume an existing
  branch/PR after a Git/CI failure rather than recreating it. If main advanced,
  revalidate the same batch against fresh main and update the same PR; do not
  merge stale output or relax checks. No publication claim until live probes
  pass.

### D1 scope and exact parity

Cloudflare D1 currently has a separately pinned, immutable full-catalogue
snapshot used for exact Explore recipe tags. Publishing Pages makes a recipe
available in Cook even when the previous D1 snapshot cannot satisfy exact
runtime parity. It does **not** activate a new Explore snapshot. The existing
regression workflow already exports a normalized, locally verified catalogue
package (artifact `hatri-catalogue-<exact commit SHA>`). Reuse this; no
per-batch D1 SQL generator is needed. For optional local preparation use
`--d1-output <new-external-directory>`, which produces the same staged and
normalized SQL, row-hash report and rollback SQL without contacting D1.

Remote D1 import, remote row-hash validation, quota checks, snapshot pin
activation and rollback still require the established
[verified migration procedure](archive/MIGRATION_HISTORY.md#cloudflare-migration).
Do not mark a prepared candidate as active; do not mutate the pinned snapshot
in place. Full snapshot imports for every recipe batch can be expensive in D1
write allowance, so do not automatically import one on each content PR.
Automating incremental D1 activation requires a separately tested compatible
catalogue versioning upgrade; do not bypass the current exact-parity gate.
