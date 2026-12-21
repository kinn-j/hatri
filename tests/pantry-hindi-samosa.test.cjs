const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const {audit} = require('../scripts/audit-recipe-pantry.cjs');

const root = path.resolve(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');

function functionSource(name) {
  const start = html.indexOf('function ' + name + '(');
  assert.ok(start >= 0, name + ' exists');
  let depth = 0;
  for (let i = html.indexOf('{', start); i < html.length; i++) {
    if (html[i] === '{') depth++;
    else if (html[i] === '}' && --depth === 0) return html.slice(start, i + 1);
  }
  throw Error('Cannot extract ' + name);
}

test('every catalog pantry label has a packaged Hindi equivalent', () => {
  const ctx = vm.createContext({});
  for (const file of ['src/i18n/hindi-catalog.js', 'src/i18n/recipe-pantry-hindi.js']) {
    vm.runInContext(fs.readFileSync(path.join(root, file), 'utf8'), ctx);
  }
  const labels = ctx.HATRI_HINDI_CATALOG.ingredients;
  const missing = audit.catalogEntries.filter(([, label]) => !/[\u0900-\u097f]/.test(labels[label] || ''));
  assert.ok(audit.catalogEntries.length >= 400, 'audit all pantry catalog packs');
  assert.deepEqual(Array.from(missing), [], 'no ingredient relies on Google Translate for Hindi');
  assert.equal(labels['Fresh coriander leaves (hara dhaniya)'], 'हरा धनिया (ताज़ी पत्तियाँ)');
  assert.equal(labels['Tulsi leaves'], 'तुलसी के पत्ते');
  assert.equal(audit.catalogEntries.find(([id]) => id === 'cumin')?.[1], 'Ground cumin');
  assert.equal(labels['Ground cumin'], 'जीरा पाउडर');
  assert.equal(labels['Cumin seeds (jeera)'], 'जीरा');
  assert.notEqual(labels['Ground cumin'], labels['Cumin seeds (jeera)'], 'ground cumin and whole seeds remain distinct');
});

test('the final pantry selector has coriander and one tulsi but no samosa tiles', () => {
  const ctx = vm.createContext({
    CATS: [['Herbs', [
      ['coriander', 'Fresh coriander leaves (hara dhaniya)'],
      ['tulsi', 'Tulsi (holy basil)'],
      ['tulsileaves', 'Tulsi leaves'],
      ['samosa', 'Prepared vegetarian samosa'],
      ['readymadesamosa', 'Ready-made samosas']
    ]]],
    NAME: {}
  });
  const start = html.indexOf('/* ===== Smart pantry groups ===== */');
  const end = html.indexOf('function pantryGroupLabel(', start);
  assert.ok(start > 0 && end > start);
  vm.runInContext(html.slice(start, end), ctx);
  const ids = ctx.CATS.flatMap(group => group[1].map(item => item[0]));
  assert.equal(ids.filter(id => id === 'tulsi').length, 1);
  assert.ok(ids.includes('coriander'));
  assert.ok(!ids.includes('tulsileaves'));
  assert.ok(!ids.includes('samosa'));
  assert.ok(!ids.includes('readymadesamosa'));
});

test('older tulsi selections migrate while dishes never stay selected as pantry goods', () => {
  const ctx = vm.createContext({
    have: {tulsileaves: 1, samosa: 1, readymadesamosa: 1},
    cart: {tulsileaves: 2, readymadesamosa: 1}
  });
  vm.runInContext(functionSource('ensureDefaultStaples'), ctx);
  vm.runInContext('ensureDefaultStaples()', ctx);
  assert.equal(ctx.have.tulsi, 1);
  assert.equal(ctx.have.tulsileaves, undefined);
  assert.equal(ctx.have.samosa, undefined);
  assert.equal(ctx.have.readymadesamosa, undefined);
  assert.equal(ctx.cart.tulsi, 2);
  assert.equal(ctx.cart.samosa, 1, 'prepared samosa remains a valid recipe shopping item');
});

test('required ready-made samosas link to the Samosa dish in the measured ingredients', () => {
  const ctx = vm.createContext({
    NAME: {samosa: 'Prepared vegetarian samosa', coriander: 'Fresh coriander leaves (hara dhaniya)'},
    have: {samosa: 1, coriander: 1},
    cart: {},
    MEALS: [['Samosa'], ['Amritsari Chole Samosa Chaat']],
    cartQuantity: () => 0,
    escapeHTML: value => String(value).replace(/&/g, '&amp;').replace(/'/g, '&#39;'),
    recipeIngredientRows: lines => lines,
    recipeExtraIngredientId: line => 'recipeextra:' + line,
    nmx: id => id === 'samosa' ? 'Ready-made samosas' : id
  });
  ['recipeIngredientIds', 'recipeIngredientAvailable', 'recipeIngredientRequirement','recipeIngredientList']
    .forEach(name => vm.runInContext(functionSource(name), ctx));
  assert.equal(ctx.recipeIngredientAvailable('samosa'), false, 'a legacy pantry choice never makes samosas ready');
  const rows = ctx.recipeIngredientList(
    ['2 ready-made vegetable samosas', '1 tbsp coriander'],
    'Amritsari Chole Samosa Chaat', ['samosa', 'coriander']
  );
  assert.match(rows, /2 ready-made vegetable samosas/);
  assert.match(rows, /data-open-dish='0'/, 'click opens the actual Samosa recipe');
  assert.match(rows, /Samosa recipe/);
  assert.equal((rows.match(/Samosa recipe/g) || []).length, 1);
  assert.match(rows, /data-oi='samosa'/, 'prepared samosas remain shoppable within a recipe');
  assert.match(rows, /recipe-ingredient-mark available/, 'coriander is a normal pantry ingredient');
});
