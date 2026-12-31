// Stable public filenames are deliberately independent of source organization.
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const groups = {
  "catalogue": [
    "vrat-recipes.js",
    "instagram-recipes.js",
    "quick-north-recipes.js",
    "desi-recipes.js",
    "additional-recipes.js",
    "street-food-recipes.js",
    "north-chaat-recipes.js",
    "no-cook-recipes.js",
    "indian-flatbreads.js",
    "cafe-recipes.js",
    "eggless-european-recipes.js",
    "regional-vegetarian-recipes.js",
    "north-india-recipes.js",
    "rajasthani-recipes.js",
    "seasonal-recipes.js",
    "winter-recipes.js",
    "international-recipes.js",
    "recipe-details.js",
    "recipe-method-reviews.js"
  ],
  "i18n": [
    "hindi-catalog.js",
    "recipe-pantry-hindi.js",
    "north-chaat-hindi.js",
    "no-cook-hindi.js",
    "indian-flatbreads-hindi.js",
    "cafe-recipes-hindi.js",
    "eggless-european-hindi.js",
    "regional-vegetarian-hindi.js",
    "north-india-hindi.js",
    "translation.js"
  ],
  "account": [
    "auth.js",
    "activity.js",
    "community-text.js",
    "recipe-comments.js",
    "recipe-explore.js",
    "recipe-reels.js"
  ],
  "ui": [
    "hero-carousel.js",
    "analytics.js",
    "discovery.js",
    "catalogue-preview.js",
    "ingredient-images.js"
  ],
  "state": [
    "preferences.js"
  ]
};
const sourcePaths = Object.freeze(Object.fromEntries(Object.entries(groups).flatMap(([group, names]) =>
  names.map(name => [name, 'src/' + group + '/' + name]))));
function sourcePath(name) {
  if (!Object.hasOwn(sourcePaths, name)) throw Error('Unknown frontend source: ' + name);
  return sourcePaths[name];
}
function readSource(name) {
  return fs.readFileSync(path.join(root, sourcePath(name)), 'utf8').replace(/\r\n?/g, '\n');
}
function publicPaths(content) {
  for (const [name, relative] of Object.entries(sourcePaths)) {
    content = content.replaceAll('./' + relative, './' + name);
  }
  return content;
}
module.exports = { sourcePaths, sourcePath, readSource, publicPaths };

