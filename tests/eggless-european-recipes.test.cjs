const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.resolve(__dirname, '..');
const context = vm.createContext({});
vm.runInContext(fs.readFileSync(path.join(root, 'src/catalogue/eggless-european-recipes.js'), 'utf8') +
  '\n;globalThis.batch=EGGLESS_EUROPEAN_RECIPES;globalThis.pantry=EGGLESS_EUROPEAN_PANTRY;', context);

test('eggless European cafe batch has 50 unique vegetarian recipes with local photos', () => {
  const rows = context.batch;
  assert.equal(rows.length, 50);
  assert.equal(new Set(rows.map(row => row.name)).size, 50);
  for (const row of rows) {
    assert.equal(row.nonveg, undefined, row.name);
    assert.ok(row.keywords.includes('eggless'), row.name);
    assert.ok(Array.isArray(row.pantry) && row.pantry.length, row.name);
    assert.ok(row.amounts.en.length && row.steps.en.length, row.name);
    assert.ok(fs.existsSync(path.join(root, row.photo)), `${row.name}: ${row.photo}`);
    assert.doesNotMatch(row.amounts.en.join(' '), /\begg?s?\b/i, row.name);
  }
});

test('eggless European pantry additions are unique and labelled', () => {
  const rows = context.pantry;
  assert.equal(new Set(rows.map(row => row[0])).size, rows.length);
  for (const [id, label] of rows) {
    assert.match(id, /^[a-z0-9]+$/);
    assert.ok(label);
  }
});
