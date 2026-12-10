# Catalogue R2 migration — copy phase

No live traffic, recipe data, user media or source photos are changed in this phase. The existing Git commit remains the recovery source; keep a separate verified full clone or archive as well.

Create a dedicated Standard R2 bucket named `hatri-catalogue`. Check total account storage and existing usage before uploading. Use a bucket-scoped S3 read/write token, AWS CLI v2 with conditional PutObject support, and Python 3.11+. Configure credentials locally through an AWS profile or environment variables; never commit credentials. Set HATRI_R2_ENDPOINT to the bucket account's HTTPS S3 endpoint. The script requires conditional writes; unsupported conditional operations fail closed.

From a clean full clone of the merged revision, run:

    python scripts/catalogue-r2-copy.py inventory --manifest ../hatri-image-manifest.json
    python scripts/catalogue-r2-copy.py copy --manifest ../hatri-image-manifest.json
    python scripts/catalogue-r2-copy.py verify --manifest ../hatri-image-manifest.json

Keep the manifest outside the repository. It records every tracked image filename, byte size and SHA-256, including icons and unused photos; identical content with the same extension shares an object. The copy refuses changed committed files, never overwrites an existing object, and downloads each object to check exact bytes. The default 8 GB upload ceiling is not an account-wide quota; lower it to available capacity if needed. A retry can reuse already verified objects. Keep the same checked-out revision and manifest for every phase.

Before cleanup: independently audit non-file image sources, inline data and external URLs, verify every recipe/ingredient/category mapping and all browser decoding, implement delivery and caching in staging, verify offline and mobile behavior, and preserve rollback. No original file removal or Git history rewriting is permitted in this phase. Do not claim completed migration from a successful inventory alone.

The existing Rulebook repository-photo requirement remains active until a subsequent verified cutover changes the publishing contract.
