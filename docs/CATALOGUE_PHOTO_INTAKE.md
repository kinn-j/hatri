# Catalogue photo intake

The existing production catalogue and Pages release remain authoritative. This workflow accepts **new reviewed WebP images only**, never modifications to existing images or user media. No binary photo is committed to Git.

## One-time setup
Merge this infrastructure PR only after its tests pass. It uses the existing repository Actions secrets `HATRI_R2_ACCESS_KEY_ID`, `HATRI_R2_SECRET_ACCESS_KEY`, `HATRI_R2_ENDPOINT`, and `HATRI_STAGING_CLOUDFLARE_TOKEN`. Confirm that the R2 token is scoped to hatri-catalogue and the deployment token can deploy the separate review Worker. No secrets in chat, ZIPs, issues or logs.

## Each batch
1. Prepare a normal candidate branch containing recipes, translations, pantry and photo mapping, catalogue workbook, and the added rows of cloudflare/catalogue-archive.json. Pin its full commit SHA. Do not merge yet.
2. Create an issue **as repository owner** with title beginning `Hatri photo intake: ` and a body line `HATRI-PHOTO-COMMIT: <40-character commit SHA>`. Attach a photo-only ZIP in a new issue comment (one ZIP per comment). It must contain exactly the expected WebPs under photos/, e.g. photos/sindhi-bhuga-chawal.webp, with ingredient files under photos/ingredients/ if needed. No scripts, manifests, directories or other files. Photos in the public issue are intended for public catalogue use; do not attach private media.
3. The default-branch workflow validates the issue owner, exact candidate manifest delta, ZIP and all bytes/dimensions before using cloud credentials. It only reads candidate JSON, never checks out or executes candidate code. Uploads are conditional and independently read back. The review Worker serves only a receipt-backed path+digest and checks bytes. A successful run posts a comment.
4. Open the ordinary release PR and run the full Chromium/WebKit regression gates. The fixture loader falls back to verified review bytes for new WebPs not yet on production. Merge only after green checks; the existing release workflow deploys image variants and the app. Validate live image bytes, recipe visibility and the D1 catalogue snapshot through the normal release process. Do not manually bypass exact-parity D1 validation.

This automates R2 intake, not the transfer of local ChatGPT-generated files into GitHub. If the chat cannot attach binary files directly, the owner still attaches the ZIP once per batch. It also does not grant broad cloud credentials to ChatGPT or bypass branch protection. Existing image paths are immutable; replacements require a separate reviewed release procedure.

If intake fails, inspect Actions logs and fix the issue, then post a new ZIP comment. Already verified identical objects can be reused safely. Do not delete existing objects. New image objects and small immutable review receipts remain private in R2; the review Worker permits exact verified photo bytes only. No automatic deletion, no user-data access, and no D1 writes occur during intake.
