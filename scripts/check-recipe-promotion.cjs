/* Audit review batches against release artifacts. No files are modified.
 * node scripts/check-recipe-promotion.cjs --all
 * node scripts/check-recipe-promotion.cjs --base <git-ref>
 */
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {execFileSync} = require('node:child_process');
const root = path.resolve(__dirname, '..');
const read = rel => JSON.parse(fs.readFileSync(path.join(root, rel), 'utf8'));
const slug = text => text.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
function checkBatch(rows, decisions, release) {
  const failures = [];
  const seen = new Set();
  for (const row of rows) {
    const name = row.name;
    if (typeof name !== 'string' || !name.trim()) {
      failures.push('Candidate is missing a name'); continue;
    }
    if (seen.has(name)) { failures.push(name + ': repeated candidate'); continue; }
    seen.add(name);
    const decision = Object.hasOwn(decisions, name) ? decisions[name] : {};
    const canonical = decision.canonicalName || name;
    const issues = [];
    if (canonical !== name && (typeof decision.reason !== 'string' || !decision.reason.trim()))
      issues.push('renamed/duplicate identity requires an explicit reason');
    if (!release.titles.has(canonical)) issues.push('missing from recipe corpus');
    if (!release.dishes.has(canonical)) issues.push('missing from Excel dish tab');
    if (!release.recipes.has(canonical)) issues.push('missing from Excel Recipes tab');
    const key = decision.photoKey || slug(canonical);
    const photo = Object.hasOwn(release.photos, key) ? release.photos[key] : null;
    if (!photo || !release.photoExists(photo)) issues.push('missing mapped live photo');
    if (issues.length) failures.push(name + ': ' + issues.join('; '));
  }
  return failures;
}
function main(args) {
  let folders = [];
  let base;
  if (args.length === 1 && args[0] === '--all') {
    const parent = path.join(root, 'content-review');
    if (fs.existsSync(parent)) folders = fs.readdirSync(parent, {withFileTypes:true})
      .filter(e => e.isDirectory() && fs.existsSync(path.join(parent, e.name, 'recipes.json')))
      .map(e => 'content-review/' + e.name);
  } else if (args.length === 2 && args[0] === '--base') {
    base = args[1];
    const changes = execFileSync('git', ['diff', '--name-only', '-z', base, 'HEAD', '--', 'content-review/'], {cwd:root,encoding:'utf8'});
    folders = [...new Set(changes.split('\0').map(file => file.match(/^(content-review\/[^/]+)\//)?.[1]).filter(Boolean))]
      .filter(dir => fs.existsSync(path.join(root,dir,'recipes.json')) ||
        changes.split('\0').includes(dir + '/recipes.json'));
  } else {
    throw Error('Use --all or --base <git-ref>');
  }
  if (!folders.length) { console.log('No affected recipe review batches.'); return 0; }
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'hatri-promotion-'));
  try {
    const output = path.join(temp,'corpus.json');
    execFileSync(process.execPath,[path.join(root,'scripts/extract-hindi-corpus.cjs'),output],{cwd:root});
    const corpus = JSON.parse(fs.readFileSync(output,'utf8'));
    const python = [
      'import json, runpy, zipfile',
      'from pathlib import Path',
      'rows = runpy.run_path("scripts/check-catalog-workbook.py")["workbook_rows"]',
      'with zipfile.ZipFile(Path("docs/Hatri_Recipe_Catalog.xlsx")) as book:',
      '    print(json.dumps([[r.get("A") for r in rows(book, sheet)] for sheet in ("sheet1.xml", "sheet2.xml")]))'
    ].join('\n');
    const pythonCommand = process.platform === 'win32' ? 'python' : 'python3';
    const [dishes,recipes] = JSON.parse(execFileSync(pythonCommand,['-c',python],{cwd:root,encoding:'utf8',maxBuffer:8*1024*1024}));
    const imageRoot = path.join(root,'images');
    const release = {
      titles:new Set(corpus.titles), dishes:new Set(dishes), recipes:new Set(recipes),
      photos:read('images/photos.json'),
      photoExists: filename => typeof filename === 'string' && path.basename(filename) === filename &&
        fs.existsSync(path.join(imageRoot,filename)) && fs.statSync(path.join(imageRoot,filename)).isFile()
    };
    const failures = [];
    let count = 0;
    for (const folder of folders.sort()) {
      const file = folder + '/recipes.json';
      const current = fs.existsSync(path.join(root,file)) ? read(file) : [];
      if (!Array.isArray(current)) throw Error(file + ' must contain an array');
      let previous = [];
      if (base) {
        // Include removed rows so deleting a draft cannot silently satisfy the gate.
        try {
          previous = JSON.parse(execFileSync('git',['show',base+':'+file],{cwd:root,encoding:'utf8',stdio:['ignore','pipe','ignore']}));
        } catch (error) {
          // A new batch has no file on the base. Propagate parse errors.
          if (!error.status) throw error;
        }
      }
      const rows = current.concat(previous.filter(row => !current.some(c => c.name === row.name)));
      const decisionFile = folder + '/promotions.json';
      const decisions = fs.existsSync(path.join(root,decisionFile)) ? read(decisionFile) : {};
      count += rows.length;
      failures.push(...checkBatch(rows,decisions,release).map(issue=>folder+': '+issue));
    }
    if (failures.length) {
      console.error(failures.join('\n'));
      console.error(failures.length+' unresolved candidates across '+count+' reviewed records. Review-only content is not a release.');
      return 1;
    }
    console.log(count+' reviewed records have release artifacts. Existing browser, Hindi, pantry and workbook regression tests remain required.');
    return 0;
  } finally { fs.rmSync(temp,{recursive:true,force:true}); }
}
module.exports = {checkBatch,slug};
if (require.main === module) process.exitCode = main(process.argv.slice(2));
