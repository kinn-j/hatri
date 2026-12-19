const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');

test('expanded recipe keeps Add to Table without order button or AI image disclosure', () => {
  const card = source.slice(source.indexOf('function card(m,expanded)'), source.indexOf('function dishPage('));
  const panel = source.slice(source.indexOf('function recipePanel(m,expanded)'), source.indexOf('function recipeSafety(m)'));
  assert.match(card, /expanded\?"":\(m\.x\.length\?/);
  assert.match(card, /tableDishButton\(m\.recipe\)/);
  assert.doesNotMatch(panel, /AI-generated dish image/);
});
function functionSource(name) {
  const start = source.indexOf('function ' + name + '(');
  assert.ok(start >= 0, `${name} exists`);
  let depth = 0, opened = false;
  for (let i = source.indexOf('{', start); i < source.length; i++) {
    if (source[i] === '{') { depth++; opened = true; }
    else if (source[i] === '}' && --depth === 0 && opened) return source.slice(start, i + 1);
  }
  throw new Error(`Could not extract ${name}`);
}

function setup() {
  const recipe = ['Paneer Pulao', 1, 12, 20, 0,
    ['paneer', 'ghee', 'cumin'], 'North Indian', 0, ['Daily'], ''];
  const have = { paneer: 1, ghee: 1, cumin: 1 };
  const context = vm.createContext({
    have, isDefaultStaple: id => id === 'salt' || id === 'water', HATRI_RECIPE_DETAILS: {},
    MEASURED_RECIPES: { 'Paneer Pulao': { amounts: { en: [
      '1 cup basmati', '150 g paneer', '½ cup peas', '1 small onion',
      '1½ tbsp ghee', '½ tsp cumin', '1 bay leaf', 'salt to taste',
      '1½ cups water', 'optional cashews',
    ] } } },
    recipeIngredientRows: lines => lines,
    recipeIngredientIds: line => {
      const words = ['basmati', 'paneer', 'peas', 'onion', 'ghee', 'cumin', 'bayleaf', 'salt', 'water', 'cashews'];
      return words.filter(id => line.toLowerCase().replace(/\s/g, '').includes(id));
    },
    recipeExtraIngredientId: line => 'recipeextra:' + line,
    effP: m => m[2], isVegetarianDish: () => true,
  });
  vm.runInContext('var recipeRequiredCache = new WeakMap(); var recipePreparedChoices = new Set();', context);
  ['recipeIngredientAvailable', 'recipeIngredientRequirement','recipeRequirementGroups','recipePreparationKey','recipePreparedOption','recipePreparedActive','recipePreparation','recipeTiming','recipeRequirements','recipeRequiredIds', 'dishState'].forEach(name => {
    vm.runInContext(functionSource(name), context);
  });
  return { context, recipe, have };
}

test('a catalog-ready recipe is planned when its measured ingredients are missing', () => {
  const { context, recipe } = setup();
  const state = context.dishState(recipe);
  assert.equal(state.x.includes('basmati'), true);
  assert.equal(state.x.includes('peas'), true);
  assert.equal(state.x.includes('water'), false, 'water never blocks readiness');
  assert.equal(state.x.includes('salt'), false, 'salt never blocks readiness');
  assert.equal(state.x.includes('cashews'), false, 'optional garnish does not block readiness');
});

test('readiness follows pantry updates, not items added to the shopping cart', () => {
  const { context, recipe, have } = setup();
  const missing = [...context.dishState(recipe).x];
  const cart = Object.fromEntries(missing.map(id => [id, 1]));
  assert.ok(Object.keys(cart).length);
  assert.ok(context.dishState(recipe).x.length, 'shopping cart does not count as pantry');
  missing.forEach(id => { have[id] = 1; });
  assert.equal(context.dishState(recipe).x.length, 0);
  delete have.peas;
  assert.deepEqual([...context.dishState(recipe).x], ['peas']);
});

test('salt and water are available when an existing pantry does not contain them', () => {
  const {context, recipe, have} = setup();
  have.basmati = have.peas = have.onion = have.bayleaf = 1;
  assert.equal(context.dishState(recipe).x.length, 0);
  delete have.salt;
  delete have.water;
  assert.equal(context.recipeIngredientAvailable('salt'), true);
  assert.equal(context.recipeIngredientAvailable('water'), true);
  assert.equal(context.dishState(recipe).x.length, 0);
});

test('measured ingredient matching caches its vocabulary across recipes', () => {
  const context = vm.createContext({ NAME: Object.fromEntries(
    Array.from({ length: 1200 }, (_, i) => ['ingredient' + i, 'Test ingredient ' + i])
  ) });
  vm.runInContext(functionSource('recipeIngredientIds'), context);
  assert.equal(context.recipeIngredientIds('1 cup test ingredient 25', []).includes('ingredient25'), true);
  const cached = context.recipeIngredientIds.terms;
  for (let i = 0; i < 200; i++) context.recipeIngredientIds('1 cup test ingredient 25', []);
  assert.equal(context.recipeIngredientIds.terms, cached, 'reuses the same normalized terms');
});

test('only one explicitly stated alternative is required; optional rows never block readiness', () => {
  const {context, recipe, have} = setup();
  context.MEASURED_RECIPES[recipe[0]].amounts.en=['150 g paneer','1 tsp ghee or cumin','optional peas'];
  let state=context.dishState(recipe);
  assert.equal(state.x.length,0);
  assert.ok(!state.h.includes('peas'));
  delete have.ghee;
  assert.ok(context.dishState(recipe).h.includes('cumin'));
  delete have.cumin;
  assert.deepEqual([...context.dishState(recipe).x],['ghee']);
});
