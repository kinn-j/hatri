/* Ensure new Hatri recipes cannot ship without matching offline Hindi content. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const vm = require('node:vm');
const {execFileSync} = require('node:child_process');

const root = path.resolve(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const sw = fs.readFileSync(path.join(root, 'sw.js'), 'utf8');
const legacy = fs.readFileSync(path.join(root, 'tests/fixtures/legacy-app/index.html'), 'utf8');
const context = {};
const script = fs.readFileSync(path.join(root, 'src/i18n/hindi-catalog.js'), 'utf8');
new vm.Script(script);
vm.runInNewContext(script, context);
vm.runInNewContext(fs.readFileSync(path.join(root, 'src/i18n/recipe-pantry-hindi.js'), 'utf8'), context);
// Interface labels live in the app's separately cached offline UI dictionary.
// Parse only its static object: this does not execute browser-only translation code.
const translator = fs.readFileSync(path.join(root, 'src/i18n/translation.js'), 'utf8');
const marker = 'const offline = new Map(Object.entries(';
const uiStart = translator.indexOf(marker) + marker.length;
const uiEnd = translator.indexOf('}));', uiStart);
assert.ok(uiStart >= marker.length && uiEnd > uiStart, 'offline UI dictionary is present');
const offlineUI = vm.runInNewContext('(' + translator.slice(uiStart, uiEnd + 1) + ')');
vm.runInNewContext(fs.readFileSync(path.join(root, 'src/catalogue/north-chaat-recipes.js'), 'utf8') +
  '\n;globalThis.NORTH_CHAAT_RECIPES=NORTH_CHAAT_RECIPES;globalThis.NORTH_CHAAT_PANTRY=NORTH_CHAAT_PANTRY;', context);
vm.runInNewContext(fs.readFileSync(path.join(root, 'src/i18n/north-chaat-hindi.js'), 'utf8'), context);
vm.runInNewContext(fs.readFileSync(path.join(root, 'src/catalogue/no-cook-recipes.js'), 'utf8') +
  '\n;globalThis.NO_COOK_ROWS=NO_COOK_ROWS;globalThis.NO_COOK_PANTRY=NO_COOK_PANTRY;', context);
vm.runInNewContext(fs.readFileSync(path.join(root, 'src/i18n/no-cook-hindi.js'), 'utf8'), context);
vm.runInNewContext(fs.readFileSync(path.join(root, 'src/catalogue/indian-flatbreads.js'), 'utf8') +
  '\n;globalThis.INDIAN_FLATBREAD_ROWS=INDIAN_FLATBREAD_ROWS;globalThis.INDIAN_FLATBREAD_RECIPES=INDIAN_FLATBREAD_RECIPES;', context);
vm.runInNewContext(fs.readFileSync(path.join(root, 'src/i18n/indian-flatbreads-hindi.js'), 'utf8'), context);
vm.runInNewContext(fs.readFileSync(path.join(root, 'src/catalogue/cafe-recipes.js'), 'utf8') +
  '\n;globalThis.CAFE_RECIPES=CAFE_RECIPES;globalThis.CAFE_PANTRY=CAFE_PANTRY;', context);
vm.runInNewContext(fs.readFileSync(path.join(root, 'src/i18n/cafe-recipes-hindi.js'), 'utf8'), context);
vm.runInNewContext(fs.readFileSync(path.join(root, 'src/catalogue/eggless-european-recipes.js'), 'utf8') +
  '\n;globalThis.EGGLESS_EUROPEAN_RECIPES=EGGLESS_EUROPEAN_RECIPES;globalThis.EGGLESS_EUROPEAN_PANTRY=EGGLESS_EUROPEAN_PANTRY;', context);
vm.runInNewContext(fs.readFileSync(path.join(root, 'src/i18n/eggless-european-hindi.js'), 'utf8'), context);
vm.runInNewContext(fs.readFileSync(path.join(root,'src/catalogue/north-india-recipes.js'),'utf8'),context);
vm.runInNewContext(fs.readFileSync(path.join(root,'src/i18n/north-india-hindi.js'),'utf8'),context);
const pack = context.HATRI_HINDI_CATALOG;

test('Hindi recipe pack is available in both apps and the installed PWA', () => {
  assert.match(html, /<script src="\.\/src\/i18n\/hindi-catalog\.js"><\/script>/);
  assert.match(legacy, /import\(hindiCatalogUrl\.href\)/);
  assert.match(sw, /'\.\/src\/i18n\/hindi-catalog\.js'/);
  assert.match(sw, /'\.\/src\/i18n\/translation\.js'/);
  assert.match(html, /<script src="\.\/src\/i18n\/translation\.js"><\/script>/);
  assert.match(sw, /'\.\/src\/i18n\/north-chaat-hindi\.js'/);
  assert.match(sw, /'\.\/src\/i18n\/no-cook-hindi\.js'/);
  assert.match(sw, /'\.\/src\/i18n\/indian-flatbreads-hindi\.js'/);
  assert.match(sw, /'\.\/src\/i18n\/cafe-recipes-hindi\.js'/);
  assert.match(sw, /'\.\/src\/catalogue\/eggless-european-recipes\.js'/);
  assert.match(sw, /'\.\/src\/i18n\/eggless-european-hindi\.js'/);
  assert.ok(pack && pack.titles && pack.steps && pack.amounts && pack.ingredients);
});

test('all authored recipe titles, amounts and methods have a packaged Hindi translation', () => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'hatri-hi-audit-'));
  const output = path.join(directory, 'corpus.json');
  try {
    execFileSync(process.execPath, [path.join(root, 'scripts/extract-hindi-corpus.cjs'), output], {cwd: root});
    const corpus = JSON.parse(fs.readFileSync(output, 'utf8'));
    const missing = {};
    for (const type of ['titles', 'ingredients', 'amounts', 'steps', 'interfaceText']) {
      missing[type] = corpus[type].filter(text => {
      const translated = type === 'interfaceText' ? offlineUI[text] || pack[type]?.[text] : pack[type]?.[text];
      return !translated || !/\p{Script=Devanagari}/u.test(translated);
    });
    }
    for (const [type, values] of Object.entries(missing)) {
      assert.deepEqual(values.slice(0, 15), [], `${type}: ${values.length} missing or non-Hindi translations (first 15)`);
    }
    assert.ok(corpus.titles.length >= 1000, 'all regional and international recipes were inventoried');
    assert.ok(corpus.steps.length >= 3000, 'all explicit cooking steps were inventoried');
    assert.equal(Object.values(corpus.recipeRows).filter(recipe => !recipe.steps.length || !recipe.amounts.length).length, 0,
      'every recipe has ingredient measurements and a method');
    const brokenRanges = [];
    const brokenMixedFractions = [];
    for (const type of ['amounts', 'steps']) for (const source of corpus[type]) {
      const hindi = pack[type][source];
      for (const [, low, high] of source.matchAll(/(?<!\w)(\d+(?:\.\d+)?)[–-](\d+(?:\.\d+)?)(?!\w)/g)) {
        if (![low, high].every(n => new RegExp(`(?<!\\d)${n.replace('.', '\\.')}(?!\\d)`).test(hindi)))
          brokenRanges.push(source);
      }
      if (/\d[¼½¾⅓⅔]/.test(source) && /(?<!\d)11\/(?:2|4)(?!\d)/.test(hindi))
        brokenMixedFractions.push(source);
    }
    assert.deepEqual(brokenRanges.slice(0, 10), [], `${brokenRanges.length} recipe ranges lost a numeric boundary`);
    assert.deepEqual(brokenMixedFractions.slice(0, 10), [], `${brokenMixedFractions.length} mixed fractions were misread`);
  } finally {
    fs.rmSync(directory, {recursive: true, force: true});
  }
});

test('app UI source is English and dynamically rendered Table labels are in the offline dictionary', () => {
  assert.doesNotMatch(html, /\p{Script=Devanagari}/u, 'Keep all authored Hindi in the central translator or catalog');
  const start = html.indexOf('function tableMealIdentity(names){');
  const end = html.indexOf('function cartDishKey(', start);
  assert.ok(start >= 0 && end > start);
  const table = html.slice(start, end);
  const labels = new Set(['Plan meals and keep track of what you cook.']);
  for (const [, label] of table.matchAll(/tableLabel\("([^"]+)"\)/g)) labels.add(label);
  for (const [, label] of table.matchAll(/tableButton\("[^"]+",[^,\n]+,"([^"]+)"/g)) labels.add(label);
  for (const name of ['TABLE_SESSIONS', 'TABLE_REASONS']) {
    const match = table.match(new RegExp(name+'=(\\[[^\\]]+\\])'));
    assert.ok(match, name);
    for (const label of JSON.parse(match[1])) labels.add(label);
  }
  for (const label of labels) assert.match(offlineUI[label] || pack.interfaceText?.[label] || '', /\p{Script=Devanagari}/u, 'Missing offline UI translation: '+label);
});
