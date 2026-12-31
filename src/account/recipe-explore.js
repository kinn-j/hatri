import {communityDetailsIssue} from './community-text.js';
import {getApp} from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-app.js';
import {getAuth,onAuthStateChanged} from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js';

const rehearsalEmptyFeed=null;
const API='https://hatri-api.kinjangid09.workers.dev/community/explore';
const auth=getAuth(getApp()),page=document.getElementById('reels-page'),feed=document.getElementById('reels-feed');
const upload=document.getElementById('reels-upload-open'),title=document.getElementById('reels-title');
const mine=document.getElementById('reels-mine'),all=document.getElementById('reels-explore');
const ID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const MAX=512*1024;
let user=auth.currentUser,own=false,next=null,loading=false,version=0,initialized=false,busy=false,editing=null;
const hi=()=>document.documentElement.lang==='hi';
const t=(en,hindi)=>hi()?hindi:en;
function node(tag,cls,text){const el=document.createElement(tag);if(cls)el.className=cls;if(text!==undefined)el.textContent=text;return el;}
function button(text,cls,click){const el=node('button',cls,text);el.type='button';el.addEventListener('click',click);return el;}
const styles=node('style');
styles.textContent=`
html:has(>body.explore-mode[data-v="reels"]),body.explore-mode[data-v="reels"]{background:var(--bg)!important}
body.explore-mode[data-v="reels"]>#reels-page{bottom:0;width:100%;background:var(--bg);color:var(--text);box-shadow:none;display:flex;flex-direction:column}
body.explore-mode[data-v="reels"]:not([class*="sh-"])>.tabbar{background:var(--nav-surface)!important;border-color:var(--nav-line)!important;box-shadow:0 8px 24px #3e344120!important}
body.explore-mode[data-v="reels"]>.tabbar button.on{background:var(--nav-active)!important}
#reels-page .reels-top{position:relative;display:grid;grid-template-columns:minmax(0,1fr) 44px;grid-template-rows:44px auto;align-items:center;gap:4px 8px;box-sizing:border-box;width:100%;max-width:none;margin:0;padding:calc(10px + var(--safe-top,0px)) max(20px,var(--safe-right,0px)) 4px max(20px,var(--safe-left,0px));background:var(--bg);pointer-events:auto}
@media(min-width:701px){#reels-page .reels-top{padding-inline:max(20px,calc(50% - 486px))}}
@media(max-width:480px){#reels-page .reels-top{padding:calc(8px + var(--safe-top,0px)) 17px 4px}}
#reels-page .reels-top #reels-back[hidden]{display:none!important}
.explore-brand{grid-area:1/1;justify-self:start;display:inline-flex;align-items:center;gap:6px;color:#720b7f;font:800 24px/1.45 var(--font-display);letter-spacing:-.065em;white-space:nowrap}
@media(max-width:480px){.explore-brand{font-size:22px}}
#reels-page .reels-top h1{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
.explore-nav{grid-area:2/1/3/3;justify-self:center;display:flex;align-items:center;justify-content:center;gap:6px;min-width:0}
#reels-page .reels-top .explore-nav button{width:auto;height:40px;min-width:0;padding:0 clamp(7px,2.1vw,16px);border:1px solid var(--line);border-radius:999px;background:var(--surface);color:var(--muted);font:700 clamp(11px,3.1vw,14px)/1 var(--font-body);white-space:nowrap}
#reels-page .reels-top .explore-nav button[aria-pressed="true"]{background:var(--action-bg);border-color:var(--action-bg);color:#fff}
#reels-page .reels-tools{grid-area:1/2;justify-self:end}
#reels-page #reels-upload-open{display:grid;place-items:center;width:44px;height:44px;padding:0;border:1px solid var(--line);border-radius:50%;background:var(--accent-bg);color:var(--green)}
#reels-page #reels-upload-open svg{width:23px;height:23px}
#reels-feed.explore-feed{flex:1;min-height:0;height:auto;box-sizing:border-box;width:100%;max-width:820px;margin:0 auto;scroll-snap-type:none;padding:0 clamp(12px,4vw,28px) var(--tabbar-content-end);scroll-padding-bottom:var(--tabbar-reserve);overflow-y:auto;overscroll-behavior:contain}
.explore-intro{position:relative;isolation:isolate;overflow:hidden;padding:clamp(17px,4vw,36px) 0 clamp(18px,4vw,30px)}
.explore-intro h2{position:relative;max-width:min(12em,77%);margin:0;color:var(--green);font-size:clamp(30px,7.4vw,54px);line-height:1.08;letter-spacing:-.045em;font-weight:800}
.explore-intro p{position:relative;max-width:min(34ch,76%);margin:12px 0 0;color:var(--muted);font-size:clamp(14px,3.8vw,17px)}
.explore-leaf{position:absolute;z-index:-1;right:-5px;top:12px;width:clamp(72px,24vw,132px);height:auto;color:#809b72;opacity:.78;pointer-events:none}
.explore-columns{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:clamp(10px,3vw,20px);align-items:start}
.explore-column{display:flex;flex-direction:column;gap:20px;min-width:0}
.explore-featured:not(:empty){margin-bottom:20px}
.explore-card{position:relative;min-width:0;background:var(--surface);border:1px solid var(--line);border-radius:clamp(15px,4.5vw,24px);box-shadow:0 2px 7px #183b2010}
.explore-card:has(.explore-options[open]){z-index:6}
.explore-photo{position:relative;overflow:hidden;border-radius:clamp(14px,4.3vw,23px) clamp(14px,4.3vw,23px) 0 0;background:var(--accent-bg);isolation:isolate}
.explore-card-body{padding:0 9px 4px}
.explore-card-body:has(.explore-caption,.explore-tags){padding-bottom:8px}
.explore-photo img{position:absolute;inset:0;display:block;width:100%;height:100%;object-fit:cover;opacity:0}
.explore-featured .explore-photo img{object-position:center}
.explore-photo img[data-decoded="1"]{opacity:1}
.explore-photo-retry{position:absolute;inset:0;margin:auto;width:max-content;height:max-content;max-width:90%;z-index:3}
.explore-byline{display:flex;align-items:center;gap:4px;padding:0;min-height:40px;color:var(--muted);font-size:12px}
.explore-avatar{display:grid;place-items:center;flex:none;width:26px;height:26px;border-radius:50%;background:var(--accent-bg);color:var(--green);font:700 11px var(--font-display)}
.explore-author{min-width:0;flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-weight:700;color:var(--text)}
.explore-like,.explore-options summary{border:0;background:transparent;color:var(--muted);cursor:pointer;min-height:40px;padding:0 4px;display:flex;align-items:center;font:600 12px var(--font-body)}
.explore-like{gap:4px}
.explore-like svg{width:16px;height:16px;fill:none;stroke:currentColor;stroke-width:1.8;stroke-linejoin:round}
.explore-like[aria-pressed="true"] svg{fill:#da494d;stroke:#da494d}
.explore-photo h3{position:absolute;z-index:2;inset:auto auto 8px 8px;margin:0;max-width:calc(100% - 16px);box-sizing:border-box;padding:6px 9px;border-radius:9px;background:transparent;color:#fff;font-size:clamp(12px,3.4vw,17px);line-height:1.25;overflow-wrap:anywhere;text-shadow:0 1px 4px #000,0 0 8px #000}
.explore-featured .explore-photo h3{font-size:clamp(16px,4.4vw,23px);inset:auto auto 12px 12px;max-width:calc(100% - 24px);padding:8px 12px}
.explore-tag{display:inline-block;padding:0;border:0;background:none;color:inherit;font:inherit;font-weight:800;text-align:start;cursor:pointer}
.explore-tag:hover{text-decoration:underline}
.explore-caption{margin:0;padding-top:5px;border-top:1px solid var(--line);font-size:14px;line-height:1.35;white-space:pre-wrap;overflow-wrap:anywhere}
.explore-byline+.explore-tags{border-top:1px solid var(--line);padding-top:5px;margin-top:0}
.explore-tags{display:flex;flex-wrap:wrap;gap:4px;padding:0;margin:7px 0 0;list-style:none}
.explore-tags li{border-radius:999px;background:var(--accent-bg);color:var(--green);padding:2px 8px;font-size:11px;overflow-wrap:anywhere;max-width:100%}
.explore-options{position:relative;flex:none}.explore-options summary{list-style:none;font-size:19px}.explore-options summary::-webkit-details-marker{display:none}
.explore-menu{position:absolute;right:0;top:36px;min-width:105px;z-index:5;display:grid;background:var(--surface);color:var(--text);border:1px solid var(--line);border-radius:12px;box-shadow:0 5px 14px #0003;padding:3px}
.explore-menu button{border:0;background:transparent;color:inherit;text-align:left;padding:10px;font:inherit;cursor:pointer}
.explore-status{text-align:center;padding:18px 8px;color:var(--muted);font-size:14px}.explore-status:empty{display:none}.explore-more{display:block;margin:12px auto}.explore-more[hidden]{display:none}
.explore-dialog{width:min(540px,calc(100% - 30px));max-height:calc(100dvh - 30px);overflow:auto;overscroll-behavior:contain;background:var(--surface);color:var(--text);border:1px solid var(--line);border-radius:26px;padding:0}
.explore-detail-photo{display:block;width:100%;max-height:62dvh;object-fit:contain;background:var(--bg)}.explore-detail-content{padding:14px 18px 20px;overflow-wrap:anywhere}.explore-detail-content h3{margin:0 0 8px}.explore-detail-content p{white-space:pre-wrap;margin:8px 0}.explore-photo-open{position:absolute;inset:0;z-index:1;border:0;background:transparent;cursor:zoom-in}.explore-photo-open:focus-visible{outline:3px solid var(--green);outline-offset:-4px}.explore-photo h3{pointer-events:none}.explore-photo h3 button{pointer-events:auto}
.explore-dialog::backdrop{background:#11281ee0}.explore-dialog [hidden]{display:none!important}
.explore-dialog-header{position:sticky;top:0;z-index:2;display:grid;grid-template-columns:minmax(48px,1fr) auto minmax(48px,1fr);align-items:center;gap:8px;padding:12px clamp(12px,4vw,24px);background:var(--surface);border-bottom:1px solid var(--line)}
.explore-dialog-header h2{margin:0;color:var(--green);font-size:clamp(15px,4.3vw,20px);text-align:center}
.explore-dialog-header>:last-child{justify-self:end}
.explore-dialog .btn{min-height:42px;border-radius:999px;font-weight:700}
.explore-dialog .btn.primary{background:var(--action-bg);border-color:var(--action-bg);color:#fff}
.explore-dialog .explore-submit{display:inline-flex;align-items:center;justify-content:center;gap:6px;white-space:nowrap}
.explore-dialog .explore-submit[aria-busy="true"]{opacity:1;cursor:wait}
.explore-submit-spinner{display:inline-block;flex:none;width:14px;height:14px;border:2px solid currentColor;border-right-color:transparent;border-radius:50%;animation:explore-submit-spin .7s linear infinite}
@keyframes explore-submit-spin{to{transform:rotate(360deg)}}
@media(prefers-reduced-motion:reduce){.explore-submit-spinner{animation:none}}
.explore-dialog .explore-close{justify-self:start;width:42px;padding:0;font-size:22px;line-height:1}
.explore-stage{display:grid;gap:15px;padding:16px clamp(14px,5vw,26px) 22px}
.explore-photo-stage{display:grid;place-items:center;min-height:120px;background:var(--accent-bg);border-radius:19px;overflow:hidden}
.explore-photo-stage canvas,.explore-photo-stage img{display:block;width:100%;height:auto;max-height:min(43dvh,400px);object-fit:contain}
.explore-source{display:grid;grid-template-columns:1fr 1fr;gap:10px}
.explore-source .btn{width:100%}.explore-source .explore-file{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);padding:0}
.explore-source-art{display:grid;place-items:center;min-height:clamp(160px,43vw,235px);border-radius:19px;background:radial-gradient(ellipse at 50% 35%,var(--surface),var(--accent-bg));color:var(--green)}
.explore-source-art svg{width:54px;height:54px;fill:none;stroke:currentColor;stroke-width:1.15;stroke-linecap:round;stroke-linejoin:round}
.explore-fields{display:grid;gap:12px}.explore-fields label,.explore-adjust label{display:grid;gap:4px;font-size:14px;font-weight:700}
.explore-dialog :is(input:not([type=file]),textarea,select){width:100%;min-width:0;padding:9px 12px;border:1px solid var(--line);border-radius:12px;background:var(--bg);color:var(--text);font:inherit;font-size:16px}
.explore-dialog input[type=range]{padding:4px 0;accent-color:var(--accent)}
.explore-dialog textarea{resize:vertical;min-height:72px}.explore-dialog .note{margin:0}
.explore-adjust{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px 13px}
.explore-dialog .explore-search{display:flex;align-items:center;gap:4px}.explore-search input{flex:1}
.explore-dialog .explore-clear{width:42px;flex:none;padding:0;font-size:22px}
.explore-matches{display:grid;gap:2px;max-height:190px;overflow:auto;overscroll-behavior:contain;border:1px solid var(--line);border-radius:12px;padding:4px}
.explore-matches button{min-height:40px;text-align:start;border:0;border-radius:8px;padding:6px 10px;color:var(--text);background:var(--accent-bg);font:inherit;cursor:pointer}
.explore-dialog-actions{display:flex;align-items:center;justify-content:space-between;gap:8px}
.explore-dialog-status{margin:0;padding:0 20px 16px;color:var(--muted)}.explore-dialog-status:empty{display:none}
.explore-dialog :focus-visible,.explore-card :focus-visible{outline:2px solid var(--accent);outline-offset:1px}
@media(max-width:560px){.explore-dialog:not(.explore-report){width:100%;max-width:none;height:100%;max-height:100%;margin:0;border:0;border-radius:0}.explore-dialog-header{padding-top:calc(10px + var(--safe-top))}.explore-stage{padding-bottom:calc(20px + env(safe-area-inset-bottom,0px))}}
.explore-dialog.explore-report{
 --report-top:calc(var(--safe-top,0px) + 16px);--report-bottom:calc(env(safe-area-inset-bottom,0px) + 16px);
 position:fixed;inset:var(--report-top) calc(var(--safe-right,0px) + 16px) var(--report-bottom) calc(var(--safe-left,0px) + 16px);
 margin:auto;box-sizing:border-box;width:min(360px,calc(100% - 32px - var(--safe-left,0px) - var(--safe-right,0px)));
 max-height:calc(100dvh - var(--report-top) - var(--report-bottom));padding:20px;
}
.explore-report[open]{display:grid;grid-template-columns:minmax(0,1fr);gap:8px}
.explore-report h2{margin:0 0 8px;font:700 18px/1.35 var(--font-display,system-ui);text-align:center}
.explore-report .btn{min-height:44px;white-space:normal;overflow-wrap:anywhere}
.explore-report .btn:last-child{margin-top:4px;color:var(--accent);font-weight:700}
`;
document.body.classList.add('explore-mode');
const headerBrand=node('span','explore-brand'),headerNav=node('nav','explore-nav');
const brandWordmark=document.querySelector('.nav .logo .brand-wordmark')?.cloneNode(true);
if(brandWordmark)headerBrand.append(brandWordmark);
headerBrand.lang='en';headerBrand.translate=false;headerNav.translate=false;title.translate=false;upload.translate=false;
title.before(headerBrand,headerNav);
headerNav.append(all,mine);all.hidden=false;mine.hidden=false;
document.getElementById('reels-back').hidden=true;
document.head.append(styles);
page.setAttribute('aria-labelledby',title.id);
feed.className='explore-feed';
const nav=document.querySelector('.tabbar [data-view="reels"]');
if(nav){nav.setAttribute('aria-label',t('Explore','खोजें'));nav.querySelector('span').textContent=t('Explore','खोजें');}
const intro=node('section','explore-intro'),featured=node('div','explore-featured');
const introHeading=node('h2'),introCopy=node('p');intro.translate=false;
const leaf=document.createElementNS('http://www.w3.org/2000/svg','svg');
leaf.setAttribute('class','explore-leaf');leaf.setAttribute('viewBox','0 0 110 150');leaf.setAttribute('aria-hidden','true');leaf.setAttribute('focusable','false');
const stem=document.createElementNS(leaf.namespaceURI,'path');stem.setAttribute('d','M110 146 C82 115 68 83 40 37 M82 112 Q62 108 37 100 M70 91 Q85 73 87 51 M57 70 Q39 64 20 53 M46 50 Q55 30 53 15 M95 129 Q103 105 104 85');stem.setAttribute('fill','none');stem.setAttribute('stroke','currentColor');stem.setAttribute('stroke-width','1.8');leaf.append(stem);
for(const d of ['M40 37 Q12 28 10 2 Q35 8 40 37','M53 29 Q44 9 56 0 Q68 15 53 29','M46 63 Q14 68 0 47 Q28 43 46 63','M63 76 Q61 49 80 40 Q85 62 63 76','M87 67 Q76 45 91 29 Q101 50 87 67','M61 107 Q27 116 14 95 Q44 91 61 107','M104 107 Q91 82 109 70 Q119 90 104 107','M90 126 Q65 139 49 125 Q68 114 90 126']){
 const p=document.createElementNS(leaf.namespaceURI,'path');p.setAttribute('d',d);p.setAttribute('fill','currentColor');leaf.append(p);
}
intro.append(leaf,introHeading,introCopy);
function syncHeader(){
 const explore=t('Explore','खोजें'),myProfile=t('My profile','मेरी प्रोफ़ाइल'),add=t('Add photo','फोटो डालें');
 title.textContent=own?myProfile:explore;
 headerNav.setAttribute('aria-label',t('Explore pages','खोजें पृष्ठ'));
 all.textContent=explore;mine.textContent=myProfile;
 for(const [control,label,selected] of [[all,explore,!own],[mine,myProfile,own]]){
  control.setAttribute('aria-label',label);control.title=label;control.setAttribute('aria-pressed',String(selected));
 }
 upload.setAttribute('aria-label',add);upload.title=add;
 feed.setAttribute('aria-label',own?t('My photos','मेरी तस्वीरें'):t('Explore photo feed','खोजें फोटो फ़ीड'));
 introHeading.textContent=t('Home-cooked food stories','घर के खाने की कहानियाँ');
 introCopy.textContent=t('Real meals, real cooks, real inspiration from the Hatri community.','हटरी समुदाय के घर के खाने और उसे बनाने वालों से प्रेरणा लें।');
}
syncHeader();
new MutationObserver(syncHeader).observe(document.documentElement,{attributes:true,attributeFilter:['lang']});
const columns=node('div','explore-columns'),left=node('div','explore-column'),right=node('div','explore-column');
columns.append(left,right);
const status=node('p','explore-status');status.setAttribute('role','status');
const more=button(t('Load more','और देखें'),'btn explore-more',()=>load(false));more.hidden=true;
const reviewPhotos=button(t('Review photos','फ़ोटो की समीक्षा करें'),'btn explore-more',openReviews);
reviewPhotos.hidden=true;
let reviewDialog=null;
feed.replaceChildren(intro,reviewPhotos,featured,columns,status,more);
const dialog=node('dialog','explore-dialog'),form=node('form'),heading=node('h2');
heading.id='explore-dialog-title';dialog.setAttribute('aria-labelledby',heading.id);
const close=button('×','btn explore-close',()=>dialog.close());
close.setAttribute('aria-label',t('Close','बंद करें'));
const submit=node('button','btn primary explore-submit'),submitLabel=node('span','',t('Post','पोस्ट करें')),submitSpinner=node('span','explore-submit-spinner');
submit.type='submit';submitSpinner.hidden=true;submitSpinner.setAttribute('aria-hidden','true');submit.append(submitSpinner,submitLabel);
function setSubmitBusy(active,job){
 submitSpinner.hidden=!active;
 if(active)submit.setAttribute('aria-busy','true');else submit.removeAttribute('aria-busy');
 submitLabel.textContent=active?(job?t('Saving…','सहेजा जा रहा है…'):t('Posting…','पोस्ट हो रही है…')):(job?t('Save','सहेजें'):t('Post','पोस्ट करें'));
}
const dialogHeader=node('header','explore-dialog-header');dialogHeader.append(close,heading,submit);
const sourceStage=node('section','explore-stage'),editorStage=node('section','explore-stage'),postStage=node('section','explore-stage');
const sourceArt=node('div','explore-source-art');
const galleryIcon=document.querySelector('#reels-video-pick svg')?.cloneNode(true);
if(galleryIcon)sourceArt.append(galleryIcon);
const sources=node('div','explore-source');
function photoSource(id,label,capture){
 const input=node('input','explore-file');
 input.id=id;input.type='file';input.accept='image/*';input.tabIndex=-1;
 if(capture)input.setAttribute('capture','environment');
 const pick=button(label,'btn',()=>{input.value='';input.click();});
 input.setAttribute('aria-label',label);
 input.addEventListener('change',()=>{if(input.files[0])void choosePhoto(input.files[0]);});
 sources.append(input,pick);
 return pick;
}
photoSource('explore-camera-input',t('Camera','कैमरा'),true);
const gallery=photoSource('explore-photo-input',t('Gallery','गैलरी'),false);
const keepPhoto=button(t('Use current photo','मौजूदा फोटो इस्तेमाल करें'),'btn',()=>showStage('editor',heading));
sourceStage.append(sourceArt,sources,keepPhoto);
const photoStage=node('div','explore-photo-stage'),preview=node('canvas');
preview.setAttribute('role','img');preview.setAttribute('aria-label',t('Selected photo preview','चुनी गई फोटो'));
const existingPhoto=node('img');existingPhoto.alt=t('Published photo','प्रकाशित फोटो');existingPhoto.hidden=true;
photoStage.append(preview,existingPhoto);
const adjustments=node('div','explore-adjust');
function control(label,input){
 const wrapper=node('label','',label);wrapper.append(input);return wrapper;
}
function optionControl(id,label,options){
 const input=node('select');input.id=id;
 for(const [value,text] of options){const option=node('option','',text);option.value=value;input.append(option);}
 adjustments.append(control(label,input));return input;
}
function range(id,label,min,max,value){
 const input=node('input');Object.assign(input,{id,type:'range',min,max,value,defaultValue:value});
 adjustments.append(control(label,input));return input;
}
const crop=optionControl('explore-crop',t('Crop','काटें'),[
 ['original',t('Original','मूल फोटो')],['1',t('Square','चौकोर')],['0.8',t('Portrait','पोर्ट्रेट')],['1.5',t('Landscape','लैंडस्केप')]
]);
const filter=optionControl('explore-filter',t('Filter','फ़िल्टर'),[
 ['original',t('Original','मूल रंग')],['warm',t('Warm','गर्म रंग')],['vivid',t('Vivid','चमकीले रंग')],['mono',t('Black and white','काला और सफ़ेद')]
]);
const zoom=range('explore-zoom',t('Zoom','ज़ूम'),100,250,100);
const brightness=range('explore-brightness',t('Brightness','चमक'),60,140,100);
const horizontal=range('explore-horizontal',t('Horizontal position','दाएँ-बाएँ खिसकाएँ'),0,100,50);
const vertical=range('explore-vertical',t('Vertical position','ऊपर-नीचे खिसकाएँ'),0,100,50);
const changePhoto=button(t('Change photo','फोटो बदलें'),'btn',()=>showStage('source',gallery));
const nextStep=button(t('Next','आगे'),'btn primary',()=>showStage('post',heading));
const editorActions=node('div','explore-dialog-actions');
editorActions.append(changePhoto,nextStep);editorStage.append(adjustments,editorActions);

const fields=node('div','explore-fields'),recipe=node('input');
Object.assign(recipe,{id:'explore-recipe-input',type:'text',required:true,maxLength:140,autocomplete:'off',placeholder:t('Search Hatri dishes','हटरी में डिश खोजें')});
const recipeLabel=node('label','',t('Dish name','डिश का नाम'));recipeLabel.htmlFor=recipe.id;
const search=node('div','explore-search');
const clear=button('×','btn explore-clear',()=>{recipe.value='';updateMatches();recipe.focus();});
clear.setAttribute('aria-label',t('Clear dish search','खोज साफ़ करें'));search.append(recipe,clear);
const matches=node('div','explore-matches');matches.hidden=true;matches.translate=false;
matches.setAttribute('role','group');matches.setAttribute('aria-label',t('Matching Hatri dishes','मिलती हुई हटरी डिश'));
const dishHint=node('p','note');dishHint.id='explore-dish-hint';dishHint.setAttribute('role','status');
recipe.setAttribute('aria-describedby',dishHint.id);
const dishField=node('div');dishField.append(recipeLabel,search,dishHint,matches);
const caption=node('textarea');Object.assign(caption,{id:'explore-caption',maxLength:500,rows:2,placeholder:t('Tell us about your dish','अपनी डिश के बारे में बताएँ')});
const tags=node('input');Object.assign(tags,{id:'explore-tags',type:'text',maxLength:160,placeholder:t('Separate with commas','कॉमा से अलग करें')});
const back=button(t('Back to edits','फोटो संपादन पर लौटें'),'btn',()=>showStage('editor',heading));
const postActions=node('div','explore-dialog-actions');postActions.append(back);
fields.append(dishField,control(t('Caption (optional)','कैप्शन (वैकल्पिक)'),caption),control(t('Tags (optional)','टैग (वैकल्पिक)'),tags));
postStage.append(fields,postActions);
const info=node('p','explore-dialog-status');info.setAttribute('role','status');
form.append(dialogHeader,sourceStage,editorStage,postStage,info);dialog.append(form);document.body.append(dialog);
let photoImage=null,selection=0,selectedDish=null,catalogue=[],stage='';
function recipes(){return new Map((window.MEALS||[]).map((r,i)=>[r[0],i]));}
function dishLabel(name){return (hi()&&window.HatriTranslation?.lookup(name))||name;}
function normalize(value){return value.trim().normalize('NFKC').toLowerCase();}
function updateMatches(){
 recipe.setCustomValidity('');matches.replaceChildren();
 const term=normalize(recipe.value);
 if(selectedDish&&recipe.value!==selectedDish.label)selectedDish=null;
 if(!term||selectedDish){
  matches.hidden=true;
  dishHint.textContent=selectedDish?.mapped?t('Linked to a Hatri recipe','हटरी रेसिपी से जुड़ी है'):
   selectedDish?t('New dish name','नई डिश का नाम'):'';
  return;
 }
 const hits=catalogue.filter(d=>d.english.includes(term)||d.local.includes(term)).sort((a,b)=>
  Number(b.english.startsWith(term)||b.local.startsWith(term))-Number(a.english.startsWith(term)||a.local.startsWith(term)));
 function choose(value,label){
  matches.append(button(label,'',()=>{selectedDish=value;recipe.value=value.label;updateMatches();recipe.focus();}));
 }
 for(const hit of hits.slice(0,8))choose({name:hit.name,label:hit.label,mapped:true},hit.label);
 const exactMatch=hits.some(d=>d.english===term||d.local===term);
 if(!exactMatch)choose({name:recipe.value.trim(),label:recipe.value.trim(),mapped:false},
  t('Use new dish: ','नई डिश इस्तेमाल करें: ')+recipe.value.trim());
 matches.hidden=false;
 dishHint.textContent=hits.length?'':t('No Hatri recipe found. You can use your own dish name.','हटरी में रेसिपी नहीं मिली। आप अपनी डिश का नाम इस्तेमाल कर सकते हैं।');
}
function showStage(value,focus){
 stage=value;info.textContent='';
 sourceStage.hidden=value!=='source';editorStage.hidden=value!=='editor';postStage.hidden=value!=='post';
 submit.hidden=value!=='post';back.hidden=!!editing;keepPhoto.hidden=!photoImage;
 heading.textContent=value==='source'?t('Choose a photo','फोटो चुनें'):value==='editor'?t('Edit photo','फोटो संपादित करें'):
  editing?t('Edit post','पोस्ट संपादित करें'):t('Post to Hatri','हटरी पर पोस्ट करें');
 heading.tabIndex=-1;
 if(value!=='source')(value==='editor'?editorStage:postStage).prepend(photoStage);
 dialog.scrollTop=0;
 focus?.focus();
}
function profile(){window.toast?.(t('Sign in to continue.','जारी रखने के लिए साइन इन करें।'));document.querySelector('[data-rr-profile-open]')?.click();}
function requireUser(){if(!nativeCommunityAvailable()){void window.HatriRefreshCommunity?.();return false;}if(user&&!user.isAnonymous&&auth.currentUser===user)return true;profile();return false;}
function openForm(item=null){
 if(busy||!requireUser())return;
 editing=item;form.reset();photoImage=null;selectedDish=null;
 catalogue=[...recipes().keys()].map(name=>{
  const label=dishLabel(name);return {name,label,english:normalize(name),local:normalize(label)};
 });
 existingPhoto.hidden=!item;preview.hidden=!!item;
 setSubmitBusy(false,item);
 if(item){
  const mapped=item.mapped!==false,label=mapped?dishLabel(item.recipeName):item.recipeName;
  selectedDish={name:item.recipeName,label,mapped};recipe.value=label;
  if(item.reviewed===0)void ownerPreview(item,existingPhoto);else existingPhoto.src=API+'/'+item.id+'/photo';
  caption.value=item.caption||'';tags.value=(item.tags||[]).join(', ');
 }
 updateMatches();showStage(item?'post':'source');
 dialog.showModal();
}
async function choosePhoto(source){
 const generation=++selection;
 info.textContent=t('Opening photo…','फोटो खोली जा रही है…');
 try{
  if(source.size>20*1024*1024)throw Error('invalid_photo');
  const url=URL.createObjectURL(source),image=new Image();
  try{await new Promise((resolve,reject)=>{image.onload=resolve;image.onerror=()=>reject(Error('invalid_photo'));image.src=url;});}
  finally{URL.revokeObjectURL(url);}
  if(generation!==selection||!dialog.open)return;
  if(!image.naturalWidth||!image.naturalHeight||image.naturalWidth*image.naturalHeight>50000000)throw Error('invalid_photo');
  photoImage=image;
  for(const input of [crop,filter])input.selectedIndex=0;
  for(const input of [zoom,brightness,horizontal,vertical])input.value=input.defaultValue;
  renderPhoto(preview,640);showStage('editor',heading);
 }catch(error){if(generation===selection&&dialog.open)info.textContent=explain(error);}
}
let previewFrame=0;
adjustments.addEventListener('input',()=>{
 cancelAnimationFrame(previewFrame);
 previewFrame=requestAnimationFrame(()=>{if(photoImage&&stage==='editor')renderPhoto(preview,640);});
});
nextStep.addEventListener('click',()=>{if(photoImage)renderPhoto(preview,640);});
recipe.addEventListener('input',updateMatches);
tags.addEventListener('input',()=>tags.setCustomValidity(''));
dialog.addEventListener('cancel',e=>{if(busy)e.preventDefault();});
dialog.addEventListener('close',()=>{
 selection++;cancelAnimationFrame(previewFrame);photoImage=null;preview.width=preview.height=1;existingPhoto.removeAttribute('src');
 form.reset();editing=null;stage='';recipe.setCustomValidity('');tags.setCustomValidity('');
});
upload.addEventListener('click',()=>openForm());
const nativeCommunityAvailable=()=>!document.querySelector('meta[name="hatri-native-app"]')||window.HatriNativeCommunityReady===true;
async function request(method,suffix='',body,contentType,preview=false){
 if(!nativeCommunityAvailable())throw Error('community_unavailable');
 const current=user;const registered=current&&!current.isAnonymous;
 if(method==='POST'&&!registered)throw Error('sign_in');
 const token=registered?await current.getIdToken():null;
 if(current!==user||(registered&&auth.currentUser!==current))throw Error('account_changed');
 const submitting=method==='POST'&&(body instanceof FormData||contentType==='image/jpeg'||(typeof body==='string'&&JSON.parse(body).action==='edit'));
 const terms=submitting&&window.HatriCommunityTermsHeader?window.HatriCommunityTermsHeader():{};
 const response=await fetch(API+suffix,{method,credentials:'omit',redirect:'error',cache:'no-store',signal:AbortSignal.timeout(30000),headers:{...(token?{Authorization:'Bearer '+token}:{}),...(contentType?{'Content-Type':contentType}:{}),...terms},...(body?{body}:{})});
 if(preview&&response.ok&&response.headers.get('Content-Type')!=='image/jpeg')throw Error('photo_unavailable');
 const result=preview&&response.ok?await response.blob():await response.json();
 if(current!==user||(registered&&auth.currentUser!==current))throw Error('account_changed');
 if(!response.ok)throw Object.assign(Error(result.error||'request_failed'),{reason:result.reason});
 return result;
}
const post=body=>request('POST','',JSON.stringify(body),'application/json');
function textWarning(reason){
 return reason==='phone'?t('Remove the phone number before posting.','पोस्ट करने से पहले फ़ोन नंबर हटा दें।'):
  t('Remove inappropriate language from the dish name, caption or tags.','डिश के नाम, कैप्शन या टैग से अनुचित भाषा हटा दें।');
}
function explain(e){
 if(e.message==='invalid_details'&&e.reason)return textWarning(e.reason);
 const messages={
  media_daily_budget:t('You’ve used today’s five uploads. Try again after midnight UTC.','आज के पाँच अपलोड पूरे हुए। रात 12 बजे UTC के बाद फिर कोशिश करें।'),
  media_cooldown:t('Wait 30 seconds between uploads, then tap Post again.','अपलोड के बीच 30 सेकंड रुकें, फिर पोस्ट करें।'),
  media_service_budget:t('Photo uploads are paused for everyone. Please try again later.','फ़िलहाल सभी के लिए फोटो अपलोड रुका है। बाद में फिर कोशिश करें।'),
  invalid_dish:t('Choose a current Hatri recipe or enter a new dish name.','हटरी की रेसिपी चुनें या नई डिश का नाम डालें।'),
  invalid_details:t('Check the dish name, caption and tags.','डिश का नाम, कैप्शन और टैग जाँचें।'),
  community_terms_required:t('Accept the community rules before posting.','पोस्ट करने से पहले समुदाय के नियम स्वीकार करें।'),
  invalid_photo:t('Choose a supported photo under 20 MB.','20 MB से छोटी मान्य फोटो चुनें।'),
  explore_unavailable:t('Explore is temporarily unavailable. Please retry later.','एक्सप्लोर अभी उपलब्ध नहीं है। बाद में फिर प्रयास करें।'),
  account_check_failed:t('Your account could not be verified. Sign in again and retry.','खाते की पुष्टि नहीं हुई। फिर साइन इन करें।'),
  upload_failed:t('Photo upload could not be confirmed. Please retry.','फोटो अपलोड की पुष्टि नहीं हुई। फिर प्रयास करें।')
 };
 return messages[e.message]||t('Could not complete this request. Please retry.','अनुरोध पूरा नहीं हुआ। फिर प्रयास करें।');
}
function renderPhoto(canvas,maxSize){
 const image=photoImage;
 if(!image)throw Error('invalid_photo');
 const {naturalWidth:width,naturalHeight:height}=image;
 const aspect=Number(crop.value)||width/height,magnification=Number(zoom.value)/100;
 const cropWidth=Math.min(width,height*aspect)/magnification,cropHeight=cropWidth/aspect;
 const x=(width-cropWidth)*Number(horizontal.value)/100,y=(height-cropHeight)*Number(vertical.value)/100;
 const ratio=Math.min(1,maxSize/Math.max(cropWidth,cropHeight));
 canvas.width=Math.max(1,Math.round(cropWidth*ratio));canvas.height=Math.max(1,Math.round(cropHeight*ratio));
 const ctx=canvas.getContext('2d');if(!ctx)throw Error('invalid_photo');
 ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);
 ctx.drawImage(image,x,y,cropWidth,cropHeight,0,0,canvas.width,canvas.height);

 // Use the same pixels for the editor and export, including on iOS WebKit.
 const light=Number(brightness.value)/100;
 if(filter.value==='original'&&light===1)return;
 const saturation=filter.value==='mono'?0:filter.value==='vivid'?1.35:1;
 const warmth=filter.value==='warm'?12:0;
 const pixels=ctx.getImageData(0,0,canvas.width,canvas.height),{data}=pixels;
 for(let i=0;i<data.length;i+=4){
  const luminance=.2126*data[i]+.7152*data[i+1]+.0722*data[i+2];
  data[i]=(luminance+(data[i]-luminance)*saturation)*light+warmth;
  data[i+1]=(luminance+(data[i+1]-luminance)*saturation)*light;
  data[i+2]=(luminance+(data[i+2]-luminance)*saturation)*light-warmth;
 }
 ctx.putImageData(pixels,0,0);
}
async function compressPhoto(){
 const canvas=node('canvas');let fallback=null;
 for(const size of [1200,960]){
  const previous=Math.max(canvas.width,canvas.height);
  renderPhoto(canvas,size);
  if(size===960&&Math.max(canvas.width,canvas.height)===previous)break;
  for(const quality of [.84,.76,.68]){
   const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/jpeg',quality));
   if(blob?.type!=='image/jpeg'||blob.size>MAX)continue;
   if(!fallback)fallback=blob;
   if(blob.size<=180*1024)return blob;
  }
 }
 if(fallback)return fallback;
 throw Error('invalid_photo');
}
form.addEventListener('submit',async e=>{
 e.preventDefault();if(stage!=='post'||busy||!requireUser())return;
 const term=normalize(recipe.value);
 const match=catalogue.find(d=>d.english===term)||catalogue.find(d=>d.local===term);
 const chosen=selectedDish||(match?{name:match.name,mapped:true}:{name:recipe.value.trim(),mapped:false});
 if(!chosen.name||/[\x00-\x1f\x7f<>]/.test(chosen.name)){
  recipe.setCustomValidity(t('Enter a valid dish name.','मान्य डिश का नाम डालें।'));recipe.reportValidity();return;
 }
 const tagList=[...new Set(tags.value.split(',').map(tag=>tag.trim().replace(/^#\s*/,'')))].filter(Boolean);
 if(tagList.length>5||tagList.some(tag=>tag.length>30||/[\x00-\x1f\x7f<>]/.test(tag))){
  tags.setCustomValidity(t('Use up to five tags of 30 characters each.','ज़्यादा से ज़्यादा पाँच टैग डालें, हर टैग 30 अक्षरों तक।'));tags.reportValidity();return;
 }
 const details={dishName:chosen.name,mapped:chosen.mapped,caption:caption.value.trim(),tags:tagList};
 const reason=communityDetailsIssue(details);
 if(reason){info.textContent=textWarning(reason);info.scrollIntoView({block:'nearest'});return;}
 const account=user,job=editing;
 busy=true;submit.disabled=close.disabled=back.disabled=true;fields.inert=true;setSubmitBusy(true,job);
 info.textContent=job?t('Saving…','सहेजा जा रहा है…'):t('Posting…','पोस्ट हो रही है…');
 try{
  // Paint the busy state before starting potentially expensive canvas work.
  await new Promise(resolve=>{const timer=setTimeout(resolve,100);requestAnimationFrame(()=>requestAnimationFrame(()=>{clearTimeout(timer);resolve();}));});
  if(user!==account||auth.currentUser!==account)throw Error('account_changed');
  let result;
  if(job)result=await post({action:'edit',id:job.id,...details});
  else{
   const blob=await compressPhoto();if(user!==account||auth.currentUser!==account)throw Error('account_changed');
   const body=new FormData();body.append('details',JSON.stringify(details));body.append('photo',blob,'hatri.jpg');
   result=await request('POST','',body);
  }
  dialog.close();
  if(result?.pendingReview){own=true;intro.hidden=true;syncHeader();}
  else if(!job)showFeed();
  feed.scrollTop=0;
  window.toast?.(result?.pendingReview?t('Saved to My profile. It will appear publicly after approval.','मेरी प्रोफ़ाइल में सहेजा गया। मंज़ूरी के बाद सभी को दिखेगा।'):job?t('Saved!','सहेज लिया!'):t('Posted!','पोस्ट हो गई!'));await load(true);
 }catch(error){if(user!==account||auth.currentUser!==account)dialog.close();else info.textContent=explain(error);}
 finally{busy=false;submit.disabled=close.disabled=back.disabled=false;fields.inert=false;setSubmitBusy(false,job);}
});
function heart(){
 const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('aria-hidden','true');
 const p=document.createElementNS(svg.namespaceURI,'path');p.setAttribute('d','M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1.1-1.1a5.5 5.5 0 0 0-7.8 7.8l1.1 1L12 21l7.8-7.6 1-1a5.5 5.5 0 0 0 0-7.8Z');svg.append(p);return svg;
}
function openPhotoDetail(item,photoURL,trigger){
 const detail=node('dialog','explore-dialog'),header=node('div','explore-dialog-header'),title=node('h2','',t('Photo details','फोटो का विवरण'));
 title.id='explore-detail-title';detail.setAttribute('aria-labelledby',title.id);
 const close=button('×','btn',()=>detail.close());close.setAttribute('aria-label',t('Close','बंद करें'));
 header.append(node('span'),title,close);
 const image=node('img','explore-detail-photo');image.alt=item.recipeName;image.src=photoURL;
 const content=node('div','explore-detail-content'),dish=node('h3','',dishLabel(item.recipeName)),author=node('p','explore-author','@'+item.username);
 author.translate=false;content.append(dish,author);
 if(item.caption){const caption=node('p','',item.caption);caption.translate=false;content.append(caption);}
 if(item.tags?.length){const tags=node('ul','explore-tags');tags.translate=false;for(const tag of item.tags)tags.append(node('li','','#'+tag));content.append(tags);}
 content.append(node('p','',String(item.likes)+' '+t('likes','पसंद')));
 detail.append(header,image,content);document.body.append(detail);
 detail.addEventListener('close',()=>{detail.remove();if(trigger.isConnected)trigger.focus();},{once:true});
 detail.addEventListener('click',event=>{if(event.target===detail)detail.close();});
 detail.showModal();
}
async function ownerPreview(item,image){
 const account=user;
 try{
  if(!item.owner||!account||account.isAnonymous)return;
  const token=await account.getIdToken();
  const response=await fetch(API+'/'+item.id+'/photo',{headers:{Authorization:'Bearer '+token},credentials:'omit',cache:'no-store',redirect:'error',signal:AbortSignal.timeout(15000)});
  if(!response.ok||response.headers.get('Content-Type')!=='image/jpeg')throw Error('photo_unavailable');
  const blob=await response.blob();
  if(blob.size>MAX||user!==account||auth.currentUser!==account||!image.isConnected||image===existingPhoto&&editing!==item)return;
  const url=URL.createObjectURL(blob);
  const release=()=>URL.revokeObjectURL(url);
  image.addEventListener('load',release,{once:true});image.addEventListener('error',release,{once:true});
  image.src=url;
 }catch{if(image.isConnected&&user===account)image.alt=t('Preview unavailable','पूर्वावलोकन उपलब्ध नहीं');}
}
function openReviews(){
 if(reviewPhotos.hidden||reviewDialog||!requireUser())return;
 const reviewer=user,d=node('dialog','explore-dialog'),header=node('div','explore-dialog-header');
 const title=node('h2','',t('Review photos','फ़ोटो की समीक्षा करें'));
 const content=node('div','explore-detail-content'),message=node('p','explore-status');
 message.setAttribute('role','status');
 const dismiss=button('×','explore-close',()=>d.close());
 dismiss.setAttribute('aria-label',t('Close','बंद करें'));
 header.append(node('span'),title,dismiss);
 d.setAttribute('aria-label',title.textContent);
 d.append(header,content,message);document.body.append(d);reviewDialog=d;
 const active=()=>d.open&&user===reviewer&&auth.currentUser===reviewer;
 let changed=false;
 d.addEventListener('close',()=>{
  d.remove();reviewDialog=null;
  if(changed&&user===reviewer&&own)void load(true);
 },{once:true});
 d.showModal();
 async function show(after){
  if(!active())return;
  d.scrollTop=0;content.replaceChildren();message.textContent=t('Loading…','लोड हो रहा है…');
  try{
   const {item,next}=await request('GET','?review=1'+(after?'&after='+encodeURIComponent(after):''));
   if(!active())return;
   if(!item){
    message.textContent=after?t('End of queue.','सूची समाप्त।'):t('No photos awaiting review.','कोई फ़ोटो समीक्षा के लिए बाकी नहीं है।');
    if(after)content.append(button(t('Start again','फिर से देखें'),'btn',()=>show()));
    return;
   }
   const {id,revision}=item;
   if(!ID.test(id)||!Number.isSafeInteger(revision)||revision<1)throw Error('invalid_review');
   const img=node('img','explore-detail-photo');img.alt=item.recipeName;
   const details=node('div');details.translate=false;
   details.append(node('h3','',item.recipeName),node('p','','@'+item.username),node('p','',item.caption),node('p','',item.tags.map(tag=>'#'+tag).join(' ')));
   content.append(img,details);
   try{
    const blob=await request('GET','?review=1&id='+id+'&revision='+revision,undefined,undefined,true);
    if(!active())return;
    if(!blob.size||blob.size>MAX)throw Error('photo_unavailable');
    const url=URL.createObjectURL(blob);
    try{img.src=url;await img.decode();}finally{URL.revokeObjectURL(url);}
    if(!active())return;
    if(!img.naturalWidth)throw Error('photo_unavailable');
   }catch{
    if(!active())return;
    img.remove();message.textContent=t('Preview unavailable or changed.','फ़ोटो उपलब्ध नहीं है या बदल गई है।');
    content.append(button(t('Retry','फिर देखें'),'btn',()=>show(after)));
    if(next)content.append(button(t('Skip','छोड़ें'),'btn',()=>show(next)));
    return;
   }
   message.textContent='';
   const actions=node('div','explore-dialog-actions');
   const skip=button(t('Skip','छोड़ें'),'btn',()=>next?show(next):d.close());
   const approve=button(t('Approve for test feed','टेस्ट फ़ीड के लिए मंज़ूर करें'),'btn primary',async()=>{
    if(!active()||!window.confirm(t('Publish this reviewed photo, caption and tags to the test feed?','इस फ़ोटो, कैप्शन और टैग को टेस्ट फ़ीड में प्रकाशित करें?')))return;
    approve.disabled=skip.disabled=true;
    try{
     if((await post({action:'approveRehearsal',id,revision})).reviewed!==true)throw Error('review_changed');
     changed=true;
     if(active()){window.toast?.(t('Approved for the test feed.','टेस्ट फ़ीड में मंज़ूर किया गया।'));await show();}
     else if(user===reviewer&&own)void load(true);
    }catch(error){
     if(!active())return;
     actions.remove();img.remove();
     message.textContent=error.message==='review_changed'?t('Post changed. Review it again.','पोस्ट बदल गई है। फिर से जाँचें।'):explain(error);
     content.append(button(t('Refresh','फिर देखें'),'btn',()=>show()));
    }
   });
   actions.append(skip,approve);content.append(actions);
  }catch{
   if(active()){
    message.textContent=t('Review queue unavailable.','समीक्षा सूची उपलब्ध नहीं है।');
    content.replaceChildren(button(t('Retry','फिर देखें'),'btn',()=>show(after)));
   }
  }
 }
 void show();
}
function reportReason(){
 return new Promise(resolve=>{
  const d=node('dialog','explore-dialog explore-report'),title=node('h2','',t('Why are you reporting this?','आप इसकी रिपोर्ट क्यों कर रहे हैं?'));
  title.id='explore-report-title';d.setAttribute('aria-labelledby',title.id);
  d.append(title);
  for(const [value,en,hindi] of [['spam','Spam','स्पैम'],['harmful','Harmful content','हानिकारक सामग्री'],['privacy','Privacy violation','गोपनीयता उल्लंघन'],['copyright','Copyright','कॉपीराइट'],['other','Other','अन्य']]){
   d.append(button(t(en,hindi),'btn',()=>d.close(value)));
  }
  d.append(button(t('Cancel','रद्द करें'),'btn',()=>d.close()));
  d.addEventListener('close',()=>{const value=d.returnValue;d.remove();resolve(value||null);},{once:true});
  document.body.append(d);d.showModal();
 });
}
function card(item,priority){
 const article=node('article','explore-card'),photo=node('div','explore-photo'),img=node('img');
 const mapped=item.mapped!==false,displayName=item.recipeName;
 photo.style.aspectRatio=String(!own&&priority===0?1.78:Math.max(.65,Math.min(1.45,item.width/item.height)));
 img.alt=displayName;img.translate=mapped;img.loading=priority<4?'eager':'lazy';img.fetchPriority=priority<2?'high':priority<4?'auto':'low';img.decoding='async';img.width=item.width;img.height=item.height;
 const photoURL=API+'/'+item.id+'/photo';
 let attempt=0;
 const retry=button(t('Retry photo','फोटो फिर लोड करें'),'btn explore-photo-retry',()=>start());retry.hidden=true;
 function failed(){delete img.dataset.decoded;photo.removeAttribute('aria-busy');retry.hidden=false;}
 async function ready(){
  const current=attempt;
  try{if(img.decode)await img.decode();if(current!==attempt)return;if(!img.naturalWidth)throw Error('decode');img.dataset.decoded='1';photo.removeAttribute('aria-busy');retry.hidden=true;}
  catch{if(current===attempt)failed();}
 }
 function start(){
  attempt++;retry.hidden=true;photo.setAttribute('aria-busy','true');delete img.dataset.decoded;
  img.removeAttribute('src');img.src=photoURL;
  if(img.complete&&img.naturalWidth)void ready();
 }
 img.addEventListener('load',ready);img.addEventListener('error',failed);
 if(item.reviewed!==0)start();
 const like=button('','explore-like',async()=>{
  if(!requireUser()||like.disabled)return;const previous=item.liked,old=item.likes;
  like.disabled=true;item.liked=!previous;item.likes=Math.max(0,old+(item.liked?1:-1));update();
  try{const result=await post({action:'like',id:item.id,liked:item.liked});item.likes=result.likes;item.liked=result.liked;}
  catch(e){item.liked=previous;item.likes=old;window.toast?.(explain(e));}finally{like.disabled=false;update();}
 });
 const count=node('span');like.append(heart(),count);
 function update(){like.setAttribute('aria-pressed',String(item.liked));like.setAttribute('aria-label',t(item.liked?'Unlike photo':'Like photo',item.liked?'पसंद हटाएँ':'पसंद करें')+' · '+item.likes);count.textContent=String(item.likes);}
 update();
 const recipeHeading=node('h3'),idx=mapped?recipes().get(item.recipeName):undefined;
 if(idx===undefined)recipeHeading.textContent=displayName;
 else{
  const tag=node('button','explore-tag',displayName);tag.type='button';
  tag.dataset.openDish=String(idx);tag.setAttribute('aria-haspopup','dialog');tag.setAttribute('aria-controls','dtray');
  recipeHeading.append(tag);
 }
 recipeHeading.translate=mapped;
 const photoOpen=button('','explore-photo-open',()=>openPhotoDetail(item,photoURL,photoOpen));photoOpen.setAttribute('aria-label',t('View photo details: ','फोटो का विवरण: ')+displayName);photoOpen.setAttribute('aria-haspopup','dialog');
 if(item.reviewed===0){if(item.owner){photo.append(img,recipeHeading);queueMicrotask(()=>void ownerPreview(item,img));}else photo.append(recipeHeading);like.hidden=true;}else photo.append(img,photoOpen,retry,recipeHeading);
 const by=node('div','explore-byline'),author=node('span','explore-author','@'+item.username);
 author.title=author.textContent;author.translate=false;
 const initials=item.username.trim().split(/\s+/).slice(0,2).map(part=>Array.from(part)[0]).join('').toLocaleUpperCase();
 const avatar=node('span','explore-avatar',initials);avatar.setAttribute('aria-hidden','true');avatar.translate=false;
 const options=node('details','explore-options'),summary=node('summary','','⋯');summary.setAttribute('aria-label',t('Photo options','फोटो विकल्प'));
 const menu=node('div','explore-menu');
 if(item.owner){
  menu.append(button(t('Edit','बदलें'),'',()=>{options.open=false;openForm(item);}));
  menu.append(button(t('Remove','हटाएँ'),'',async()=>{options.open=false;if(!requireUser()||!window.confirm(t('Remove this public photo?','यह सार्वजनिक फोटो हटाएँ?')))return;try{await post({action:'delete',id:item.id});await load(true);}catch(e){window.toast?.(explain(e));}}));
 }else menu.append(button(t('Report','रिपोर्ट करें'),'',async()=>{options.open=false;if(!requireUser())return;const reason=await reportReason();if(!['spam','harmful','privacy','copyright','other'].includes(reason))return;try{await post({action:'report',id:item.id,reason});window.toast?.(t('Report sent.','रिपोर्ट भेजी गई।'));}catch(e){window.toast?.(explain(e));}}));
 if(!item.owner&&item.blocking===true)menu.append(button(t('Block user','यूज़र ब्लॉक करें'),'',async()=>{
  options.open=false;if(!requireUser()||!window.confirm(t('Block this account and hide its posts and comments?','इस खाते की पोस्ट और टिप्पणियाँ छिपाएँ?')))return;
  try{const result=await post({action:'block',id:item.id});if(result.blocked!==true)throw Error('block_not_confirmed');await load(true);}
  catch(e){window.toast?.(explain(e));}
 }));
 options.append(summary,menu);by.append(avatar,author,like,options);
 const cardBody=node('div','explore-card-body');cardBody.append(by);article.append(photo,cardBody);
 if(item.reviewed===0)cardBody.append(node('p','explore-caption',t('Awaiting moderation','समीक्षा बाकी है')));
 if(own&&item.owner&&item.reviewed===0&&Number.isSafeInteger(item.rehearsalRevision)){
  const reviewer=user;
  const approve=button(t('Approve for test feed','टेस्ट फ़ीड के लिए मंज़ूर करें'),'btn',async()=>{
   if(user!==reviewer||!requireUser()||!img.naturalWidth||!window.confirm(t('Have you reviewed this photo, caption and tags? Approve it for everyone in rehearsal only?','क्या आपने फोटो, कैप्शन और टैग जाँच लिए हैं? इसे केवल टेस्ट फ़ीड के लिए मंज़ूर करें?')))return;
   approve.disabled=true;
   try{
    const result=await post({action:'approveRehearsal',id:item.id,revision:item.rehearsalRevision});
    if(result?.reviewed!==true)throw Error('review_changed');
    if(user===reviewer){showFeed();await load(true);}
   }catch(error){
    if(user!==reviewer)return;
    if(error.message==='review_changed'){await load(true);window.toast?.(t('Post changed. Review it again.','पोस्ट बदल गई है। फिर से जाँचें।'));}
    else{approve.disabled=false;window.toast?.(explain(error));}
   }
  });
  approve.disabled=true;
  img.addEventListener('load',()=>{if(img.naturalWidth)approve.disabled=false;},{once:true});
  cardBody.append(approve);
 }
 if(item.caption){const caption=node('p','explore-caption',item.caption);caption.translate=false;cardBody.append(caption);}
 if(item.tags?.length){
  const tags=node('ul','explore-tags');tags.translate=false;
  for(const tag of item.tags)tags.append(node('li','', '#'+tag));
  cardBody.append(tags);
 }
 return article;
}
let heights=[0,0],shown=new Set();
async function load(reset){
 if(reset)reviewPhotos.hidden=true;
 if(!nativeCommunityAvailable()){
  version++;loading=false;initialized=false;next=null;shown.clear();heights=[0,0];featured.replaceChildren();left.replaceChildren();right.replaceChildren();
  upload.disabled=true;more.textContent=t('Retry','फिर प्रयास करें');more.hidden=false;
  status.textContent=t('Explore is temporarily unavailable. Please retry.','समुदाय अभी उपलब्ध नहीं है। दोबारा प्रयास करें।');
  return;
 }
 upload.disabled=false;
 if(reset){version++;loading=false;next=null;shown=new Set();heights=[0,0];featured.replaceChildren();left.replaceChildren();right.replaceChildren();}
 if(loading||(!reset&&!next))return;
 const generation=version;loading=true;initialized=true;more.hidden=true;status.textContent=t('Loading photos…','फोटो लोड हो रही हैं…');
 try{
  const q=new URLSearchParams();if(own)q.set('mine','1');if(next)q.set('after',next);
  const result=await request('GET',q.size?'?'+q:'');
  if(generation!==version)return;
  if(!Array.isArray(result?.items))throw Error('explore_unavailable');
  if(reset)reviewPhotos.hidden=!(own&&result.canReview===true);
  for(const item of result.items){
   if(!ID.test(item.id)||shown.has(item.id)||typeof item.recipeName!=='string'||typeof item.username!=='string'||!Number.isInteger(item.width)||!Number.isInteger(item.height)||item.width<1||item.height<1)continue;
   const tile=card({...item,blocking:result.blocking===true},shown.size);
   if(!own&&!shown.size)featured.append(tile);
   else{
    const col=heights[0]<=heights[1]?0:1;(col?right:left).append(tile);
    heights[col]+=Math.max(.69,Math.min(1.54,item.height/item.width))+.26+(item.caption?.length||0)/200+(item.tags?.length ? .2 : 0);
   }
   shown.add(item.id);
  }
  if(result.items.length&&!shown.size)throw Error('explore_unavailable');
  next=typeof result.next==='string'?result.next:null;
  more.hidden=!next;more.textContent=t('Load more','और देखें');
  if(!shown.size){more.textContent=t('Refresh','फिर देखें');more.hidden=false;}
  status.textContent=shown.size?'':own?t('You have not posted any photos yet.','आपने अभी कोई फोटो नहीं डाली है।'):rehearsalEmptyFeed?t(...rehearsalEmptyFeed):t('No photos to show yet.','अभी कोई फोटो नहीं है।');
 }catch(error){
  if(generation!==version)return;
  status.textContent=explain(error);
  // Retry the same cursor; avoid discarding already rendered pages.
  more.hidden=false;more.textContent=t('Retry','फिर प्रयास करें');if(!next)initialized=false;
 }finally{if(generation===version)loading=false;}
}
more.addEventListener('click',async()=>{if(!nativeCommunityAvailable())await window.HatriRefreshCommunity?.();if(!next&&!loading)load(true);});
function showFeed(){
 reviewPhotos.hidden=true;
 reviewDialog?.close();
 own=false;intro.hidden=false;syncHeader();feed.scrollTop=0;
}
function openProfile(){
 if(!requireUser())return;
 if(own&&initialized)return;
 own=true;intro.hidden=true;syncHeader();feed.scrollTop=0;load(true);
}
mine.addEventListener('click',openProfile);
async function manageBlockedUsers(){
 const user=auth?.currentUser;
 if(!nativeCommunityAvailable()||!user||user.isAnonymous)return;
 const dialog=document.createElement('dialog');dialog.className='rr-profile-drawer';
 const title=document.createElement('h2');title.textContent='Blocked users';title.id='rr-blocks-title';dialog.setAttribute('aria-labelledby',title.id);
 const list=document.createElement('div'),close=document.createElement('button');
 close.type='button';close.className='btn';close.textContent='Close';close.addEventListener('click',()=>dialog.close());
 dialog.append(title,list,close);document.body.append(dialog);
 dialog.addEventListener('close',()=>dialog.remove(),{once:true});dialog.showModal();
 const api=API;
 const request=async(body)=>{
  const token=await user.getIdToken();
  if(auth.currentUser!==user||!dialog.open)throw Error('account_changed');
  const reply=await fetch(api+(body?'':'?blocks=1'),{method:body?'POST':'GET',headers:{Authorization:'Bearer '+token,...(body?{'Content-Type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{}),credentials:'omit',cache:'no-store',redirect:'error',signal:AbortSignal.timeout(15000)});
  const value=await reply.json();if(!reply.ok||auth.currentUser!==user||!dialog.open)throw Error('blocks_unavailable');return value;
 };
 async function load(){
  list.textContent='Loading…';
  try{
   const result=await request();list.replaceChildren();
   if(!Array.isArray(result.blocks))throw Error('blocks_unavailable');
   if(!result.blocks.length)list.textContent='No blocked users.';
   for(const row of result.blocks){
    const item=document.createElement('p'),name=document.createElement('span'),remove=document.createElement('button');
    name.textContent=(typeof row.name==='string'?row.name:'')||'Hatri cook';name.translate=false;
    remove.type='button';remove.className='btn';remove.textContent='Unblock';
    remove.onclick=async()=>{remove.disabled=true;try{const answer=await request({action:'unblock',handle:row.handle});if(answer.unblocked!==true)throw Error('not_confirmed');await load();}catch{remove.disabled=false;window.toast?.('Could not unblock. Try again.');}};
    item.append(name,remove);list.append(item);
   }
  }catch{if(dialog.open)list.textContent='Blocked-user settings are unavailable right now.';}
 }
 await load();
}

export {openProfile,manageBlockedUsers};
all.addEventListener('click',()=>{if(!own&&initialized)return;showFeed();load(true);});
if('IntersectionObserver'in window)new IntersectionObserver(entries=>{if(entries.some(e=>e.isIntersecting)&&next&&!loading&&document.body.dataset.v==='reels')load(false);},{root:feed,rootMargin:'250px'}).observe(more);
document.addEventListener('hatri:view-change',()=>{if(document.body.dataset.v==='reels'&&!initialized)load(true);});
document.addEventListener('hatri:community-readiness',()=>{if(document.body.dataset.v==='reels')load(true);else initialized=false;});
onAuthStateChanged(auth,value=>{
 if(value===user&&own)return;
 user=value;showFeed();
 if(dialog.open&&!busy)dialog.close();
 if(document.body.dataset.v==='reels')load(true);else{version++;initialized=false;loading=false;}
});
