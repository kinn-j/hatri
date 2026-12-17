const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const read=name=>fs.readFileSync(path.join(__dirname,'..',name),'utf8');
test('Hatri public privacy resource provides a visible independent account deletion request',()=>{
 const policy=read('privacy.html');
 assert.match(policy,/<title>Hatri Privacy &amp; Support<\/title>/);
 assert.match(policy,/<section[^>]+id="delete-account">/);
 assert.match(policy,/<a[^>]+href="mailto:Bowssie@gmail\.com\?subject=Hatri%20account%20deletion%20request"[^>]*>Request account deletion by email<\/a>/);
 assert.match(policy,/even if you have uninstalled Hatri/);
 assert.match(policy,/Sending a request does not itself delete the account/);
 assert.match(policy,/id="community"/);
 assert.match(policy,/id="support"/);
 assert.match(policy,/lang="hi"/);
 assert.doesNotMatch(policy,/<script\b|<form\b|privacy@hatri\.app/i);
});
test('profile always links to public support and independent deletion request',()=>{
 const html=read('index.html');
 const drawer=html.slice(html.indexOf('id="rr-profile-drawer"'),html.indexOf('id="rr-settings-heading"'));
 assert.match(drawer,/<a href="\.\/privacy\.html">Privacy policy<\/a>/);
 assert.match(drawer,/<a href="\.\/privacy\.html#delete-account">Request account deletion<\/a>/);
 assert.match(drawer,/<a href="mailto:Bowssie@gmail\.com">Privacy contact<\/a>/);
 assert.doesNotMatch(drawer,/privacy@hatri\.app/i);
 assert.ok(read('src/i18n/translation.js').includes('"Request account deletion":"खाता हटाने का अनुरोध करें"'));
 assert.ok(read('scripts/stage-site.cjs').includes("write('privacy.html',read('privacy.html'))"));
});
