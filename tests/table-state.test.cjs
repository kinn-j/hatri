const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const start = html.indexOf('function tableMealIdentity(names){');
const end = html.indexOf('function cartDishKey(', start);
assert.ok(start >= 0 && end > start);

function setup() {
  const recipe = (name, ing) => [name, 1, 15, 20, 0, ing, 'Punjabi', 0, ['Daily'], ''];
  const dishes = [
    recipe('Dal Tadka', ['toor', 'onion', 'turmeric']),
    recipe('Chapati (Roti)', ['atta']),
    recipe('Jeera Rice', ['rice', 'cumin']),
    recipe('Cucumber Raita', ['curd', 'cucumber']),
    recipe('Gulab Jamun', ['mawa', 'sugar']),
    recipe('Aloo Jeera', ['potato', 'cumin']),
  ];
  const target = {innerHTML: ''}, badge = {textContent: ''};
  const ctx = vm.createContext({
    MEALS: dishes, tableSelections: [], have: {toor: 1, atta: 1},
    cart: {tomato: 2}, cartMeals: [{name:'Soup',ingredients:['tomato'],added:['tomato']}],
    IMG: {}, $: id => id === 'table-list' ? target : id === 'tbadge' ? badge : null,
    nmx: id => id, pslug: name => name, dn: name => name,
    emo: () => '🍲', recipeImage: () => '',
    escapeHTML: value => String(value).replace(/[&<>"']/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char])),
    requiredCartIngredients: ingredients => ingredients.filter(id => !id.endsWith('?')),
    dishState: recipe => ({x: recipe[5].filter(id => !id.endsWith('?') && !ctx.have[id])}),
    renderHTML: (el, markup) => {el.innerHTML = markup;},
    renderResults: () => {}, save: () => {}, toast: () => {},
  });
  vm.runInContext(html.slice(start, end), ctx);
  const meal = {key:dishes.map(d => d[0]).join(' + '),theme:'Punjabi',items:dishes.map(d => ({n:d[0]}))};
  return {ctx, dishes, meal, target, badge};
}

test('individual dish and six-dish meal can be selected separately with no duplicate entries or cart writes', () => {
  const {ctx, dishes, meal, target, badge} = setup();
  ctx.changeTableSelection({kind:'dish',name:dishes[0][0]});
  assert.equal(ctx.tableSelections.length, 1);
  assert.equal(ctx.tableHasDish('Dal Tadka'), true);
  assert.match(ctx.tableDishButton(dishes[0]), /aria-pressed='true'/);
  ctx.changeTableSelection({kind:'meal',names:meal.items.map(d => d.n),theme:meal.theme});
  assert.equal(ctx.tableSelections.length, 2);
  assert.equal(ctx.tableHasMeal(meal.items.map(d => d.n)), true);
  assert.match(ctx.tableMealButton(meal), /aria-pressed='true'/);
  assert.match(target.innerHTML, /6-dish meal/);
  assert.match(target.innerHTML, /Dal Tadka/);
  assert.match(target.innerHTML, /Jeera Rice/);
  assert.equal((target.innerHTML.match(/class='table-dish'/g) || []).length, 7);
  assert.equal(badge.textContent, '2');
  ctx.changeTableSelection({kind:'meal',names:meal.items.map(d => d.n),theme:meal.theme});
  assert.equal(ctx.tableSelections.length, 1);
  assert.equal(ctx.tableHasDish('Dal Tadka'), true);
  assert.equal(ctx.cart.tomato, 2);
  assert.equal(ctx.cartMeals.length, 1);
});

test('saved Table selections validate types and preserve distinct recipe identities', () => {
  const {ctx, dishes} = setup();
  const names = dishes.map(d => d[0]);
  const loaded = ctx.normalizeTableSelections([
    {kind:'meal',names,theme:'Punjabi'},
    {kind:'meal',names,theme:'Punjabi duplicate'},
    {kind:'meal',names:names.slice().reverse(),theme:'Same meal in a different order'},
    {kind:'dish',name:'Dal Tadka'},
    {kind:'dish',name:'Dal Tadka'},
    {kind:'meal',names:['Dal Tadka','Dal Tadka']},
    {kind:'dish',name:9},
    null,
  ]);
  assert.equal(loaded.length, 2);
  assert.equal(loaded[0].kind, 'meal');
  assert.equal(loaded[1].name, 'Dal Tadka');
  ctx.tableSelections = loaded;
  ctx.renderTable();
  assert.match(ctx.tableMealButton({items:dishes.map(d => ({n:d[0]})),key:'ignored'}), /Add to Table/);
  assert.equal(ctx.tableRows(ctx.tableDay()).earlier.length,2,'legacy entries with unknown time appear in Earlier');
});

test('Table persists valid four- and five-dish meals without requiring six recipes', () => {
  const {ctx,dishes,target}=setup();
  const four=dishes.slice(0,4).map(d=>d[0]);
  const five=dishes.slice(0,5).map(d=>d[0]);
  const loaded=ctx.normalizeTableSelections([
    {kind:'meal',names:four,theme:'Everyday'},
    {kind:'meal',names:five,theme:'Punjabi'},
    {kind:'meal',names:dishes.slice(0,3).map(d=>d[0]),theme:'Too small'},
    {kind:'meal',names:four.concat(four),theme:'Repeated dishes'}
  ]);
  assert.equal(loaded.length,2);
  ctx.tableSelections=loaded;
  ctx.renderTable();
  assert.match(target.innerHTML,/Everyday · 4-dish meal/);
  assert.match(target.innerHTML,/Punjabi · 5-dish meal/);
  assert.equal(ctx.tableHasMeal(four),false);
  assert.equal(ctx.tableHasMeal(five),false);
  assert.equal(ctx.tableRows(ctx.tableDay()).earlier.length,2);
});

test('local session boundaries, date rollover and distinct cooking occurrences',()=>{
  const {ctx}=setup();
  for(const [hour,session] of [[0,'Late-night meals'],[5,'Breakfast'],[11,'Lunch'],[15,'Evening snacks'],[18,'Dinner'],[23,'Late-night meals']])assert.equal(ctx.tableSession(new Date(2026,11,3,hour)),session);
  assert.equal(ctx.tableShift('2026-12-31',1),'2027-01-01');
  assert.equal(ctx.tableValidDay('2026-02-30'),false);
  const a=ctx.tableNew({kind:'dish',name:'Dal Tadka'},new Date(2026,11,3,8)),b=ctx.tableNew({kind:'dish',name:'Dal Tadka'},new Date(2026,11,4,8));
  ctx.tableSelections=ctx.normalizeTableSelections([a,b]);
  assert.equal(ctx.tableSelections.length,2);
  assert.notEqual(a.tableEntryId,b.tableEntryId);
  assert.equal(ctx.tableStatus(a,0,new Date(2026,11,3,12)),'unconfirmed');
  assert.equal(ctx.tableOutcome(0,0,'cooked','',new Date(2026,11,3,9)),true);
  assert.equal(ctx.tableMove(0,'2026-12-04','Dinner'),false);
  assert.equal(ctx.tableMove(1,'2026-12-05','Dinner'),true);
  assert.equal(ctx.tableSelections[1].addedAt,b.addedAt);
  assert.equal(ctx.tableSelections[1].plannedDate,'2026-12-05');
  assert.equal(ctx.tableStats(new Date(2026,11,3,12)).total,1);
});

test('legacy Table settings keep recently cooked dishes in suggestions and preserve pantry priority', () => {
  const {ctx} = setup();
  const now = new Date();
  ctx.app = {tableAvoidRecent:1};
  ctx.tableSelections = [ctx.tableNew({kind:'dish',name:'Dal Tadka'},now)];
  ctx.tableOutcome(0,0,'cooked','',now);
  const dishes = [
    {n:'Chapati (Roti)',x:[],h:['atta'],tot:1},
    {n:'Aloo Jeera',x:['potato'],h:['cumin'],tot:2},
    {n:'Dal Tadka',x:['onion'],h:['toor'],tot:2},
  ];
  assert.deepEqual(Array.from(ctx.tablePersonalize(dishes),dish=>dish.n),
    ['Chapati (Roti)','Dal Tadka','Aloo Jeera']);
});

test('whole meal confirmations, repeat and migration',()=>{
  const {ctx,dishes}=setup();
  ctx.tableSelections=[ctx.tableNew({kind:'meal',names:dishes.map(d=>d[0]),theme:'Punjabi'},new Date(2026,11,3,12))];
  ctx.tableOutcome(0,0,'cooked','',new Date(2026,11,3,13));
  ctx.tableOutcome(0,1,'skipped','Missing ingredients');
  assert.equal(ctx.tableSelections[0].outcomes[1].reason,'Missing ingredients');
  assert.equal(ctx.tableFinished(ctx.tableSelections[0]),false);
  ctx.tableOutcome(0,'all','cooked','',new Date(2026,11,3,14));
  assert.equal(ctx.tableFinished(ctx.tableSelections[0]),true);
  assert.equal(ctx.tableSelections[0].outcomes[0].confirmedAt,new Date(2026,11,3,13).getTime());
  assert.equal(ctx.tableRepeat(0,'all'),true);
  assert.equal(Object.keys(ctx.tableSelections[1].outcomes).length,0);
  const old=ctx.normalizeTableSelections([{kind:'dish',name:'Dal Tadka'}],new Date(2026,11,3,8))[0];
  assert.equal(old.addedAt,null);
  assert.equal(ctx.normalizeTableSelections([old],new Date(2026,11,4,8))[0].plannedDate,'2026-12-03');
});

test('2.5 hour threshold, newest first and midnight use actual local addition date',()=>{
  const {ctx}=setup(),now=new Date(2026,11,3,15,0),day=ctx.tableDay(now);
  const make=(name,date)=>ctx.tableNew({kind:'dish',name},date);
  const recent=make('Dal Tadka',new Date(2026,11,3,14,59)),boundary=make('Jeera Rice',new Date(2026,11,3,12,30)),justInside=make('Aloo Jeera',new Date(2026,11,3,12,30,1)),yesterday=make('Gulab Jamun',new Date(2026,11,2,23,59));
  ctx.tableSelections=[boundary,yesterday,justInside,recent];
  assert.deepEqual(Array.from(ctx.tableRows(day,now).current,e=>e.item.name),['Dal Tadka','Aloo Jeera']);
  assert.deepEqual(Array.from(ctx.tableRows(day,now).earlier,e=>e.item.name),['Jeera Rice']);
  assert.equal(ctx.tableRows('2026-12-02',now).earlier[0].item.name,'Gulab Jamun');
  assert.equal(ctx.tableRows('2026-12-04',new Date(2026,11,4,0)).current.length,0);
  assert.equal(ctx.tableRows(day,new Date(2026,11,4,0)).earlier.length,3);
  assert.equal(ctx.tableStatus(boundary,0,now),'unconfirmed');
});
test('minimal current cards open full recipe; only Earlier has cooking radios',()=>{
  const {ctx,target}=setup(),now=new Date();
  const recent=ctx.tableNew({kind:'dish',name:'Dal Tadka'},now);
  const earlier=ctx.normalizeTableSelections([{kind:'dish',name:'Jeera Rice'}],now)[0];
  ctx.tableSelections=[earlier,recent];ctx.renderTable();
  const markup=target.innerHTML,parts=markup.split("data-table-group='earlier'");
  assert.equal(parts.length,2);
  assert.match(parts[0],/data-table-group='current'/);
  assert.match(parts[0],/class='table-preview dish-opener' data-open-dish='0'/);
  assert.doesNotMatch(parts[0],/data-table-choice|Individual dish|Planned date|table-progress|table-move/);
  assert.match(parts[1],/type='radio'/);
  assert.match(parts[1],/Cooked/);assert.match(parts[1],/Not cooked/);
  assert.doesNotMatch(markup,/Time unknown|ingredients still missing|Confirm cooking|Optional reason/);
  assert.equal(ctx.handleTableChoice({checked:true,dataset:{tableChoice:'1:0:cooked'}}),false);
  assert.equal(ctx.handleTableChoice({checked:true,dataset:{tableChoice:'0:0:cooked'}}),true);
  assert.equal(ctx.tableSelections[0].outcomes[0].status,'cooked');
  assert.equal(ctx.tableSelections[1].outcomes[0],undefined);
  ctx.handleTableAction({dataset:{tableDay:'tomorrow'}});
  assert.doesNotMatch(target.innerHTML,/table-selection|table-group|table-empty/);
});
