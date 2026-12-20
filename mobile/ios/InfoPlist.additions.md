# iOS permissions and capabilities

The guest preview requests no camera, microphone or broad photo-library access.
Do not add usage strings just to satisfy a checklist. If Explore is released,
use a system photo picker and add camera permission only if taking a photo is
implemented, with a localized purpose statement. No microphone is needed for
Hatri's current photo community.

The app target now bundles its privacy manifest for the gated authenticated candidate. Audit the actual
final SDK archive's required-reason APIs and collected data declarations before
submission; the preview declaration is not a production App Privacy questionnaire.
Configure Sign in with Apple and the matching Firebase provider only after
enrollment (see ../README.md). Do not commit private provider or signing keys.
