export const communityBlockingEnabled=env=>env?.PRODUCTION_COMMUNITY_BLOCKING==='1';
export const COMMUNITY_BLOCK_SCHEMA=['hatri_community_blocks','hatri_community_blocks_target','hatri_community_blocks_guard','hatri_community_blocks_erasure'];
export async function blockCommunityAuthor(env,viewer,author){
 if(!communityBlockingEnabled(env)||!viewer||!author||viewer===author)throw Error('community_block_denied');
 await env.DB.prepare('INSERT INTO hatri_community_blocks(blocker,blocked,created_at) VALUES(?,?,?) ON CONFLICT(blocker,blocked) DO NOTHING').bind(viewer,author,Date.now()).run();
}
export function blockFilter(alias){
 // alias is a fixed internal SQL alias, never supplied by the request.
 if(!['p','m','r'].includes(alias))throw Error('invalid block alias');
 return ' AND NOT EXISTS(SELECT 1 FROM hatri_community_blocks b WHERE (b.blocker=? AND b.blocked='+alias+'.uid) OR (b.blocked=? AND b.blocker='+alias+'.uid))';
}

export async function isCommunityBlocked(env,viewer,author){
 if(!communityBlockingEnabled(env)||!viewer||!author)return false;
 return !!await env.DB.prepare('SELECT 1 AS blocked FROM hatri_community_blocks WHERE (blocker=? AND blocked=?) OR (blocked=? AND blocker=?) LIMIT 1').bind(viewer,author,viewer,author).first();
}

export const communityReviewEnabled=env=>env?.PRODUCTION_COMMUNITY_REVIEW==='1';
export const COMMUNITY_REVIEW_SCHEMA=['hatri_discussion_review_queue','hatri_explore_review_queue','hatri_discussion_review_reset','hatri_explore_review_reset'];
export const APPLE_REVOCATION_SCHEMA=['hatri_apple_revocations','hatri_apple_revocation_erasure','hatri_apple_revocation_guard'];
export const COMMUNITY_TERMS_VERSION='2026-12-20';
export function communityTermsAccepted(request){
 return request.headers.get('X-Hatri-Community-Terms')===COMMUNITY_TERMS_VERSION;
}

// Only the blocker can list or remove their own relationships. Return an opaque
// per-blocker handle, never an account UID.
async function blockHandle(viewer,target){
 const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify([viewer,target])));
 return Array.from(new Uint8Array(bytes),b=>b.toString(16).padStart(2,'0')).join('');
}
async function ownBlocks(env,viewer){
 if(!communityBlockingEnabled(env)||!viewer)throw Error('community_block_denied');
 const {results=[]}=await env.DB.prepare("SELECT b.blocked,b.created_at,COALESCE(p.display_name,'Hatri cook') AS name FROM hatri_community_blocks b LEFT JOIN hatri_explore_profiles p ON p.uid=b.blocked WHERE b.blocker=? ORDER BY b.created_at DESC,b.blocked LIMIT 100").bind(viewer).all();
 return Promise.all(results.map(async row=>({...row,handle:await blockHandle(viewer,row.blocked)})));
}
export async function listCommunityBlocks(env,viewer){
 return (await ownBlocks(env,viewer)).map(({handle,name,created_at})=>({handle,name,createdAt:created_at}));
}
export async function unblockCommunityAuthor(env,viewer,handle){
 if(typeof handle!=='string'||!(/^[0-9a-f]{64}$/).test(handle))throw Error('invalid_block');
 const row=(await ownBlocks(env,viewer)).find(item=>item.handle===handle);
 if(!row)return false;
 await env.DB.prepare('DELETE FROM hatri_community_blocks WHERE blocker=? AND blocked=?').bind(viewer,row.blocked).run();
 return true;
}

// One visibility decision for all public content. The legacy deployment
// switches remain compatible with already configured Workers.
export function communityPublication(env,url){
 const rehearsal=!!env.HATRI_REHEARSAL_DEPLOYMENT&&
  env.APPLE_CLIENT_ID==='app.hatri.mobile.rehearsal'&&
  url.origin==='https://hatri-ios-rehearsal.kinjangid09.workers.dev';
 // A Worker binding can override the deployment default without rebuilding.
 // Unconfigured builds keep review. Rehearsal retains its isolation checks.
 const instantDefault=typeof HATRI_INSTANT_PHOTOS!=='undefined'&&HATRI_INSTANT_PHOTOS;
 const instant=env.HATRI_REHEARSAL_DEPLOYMENT
  ? rehearsal&&env.REHEARSAL_INSTANT_PHOTOS==='1'
  : (env.EXPLORE_INSTANT_PHOTOS===undefined?instantDefault:env.EXPLORE_INSTANT_PHOTOS==='1');
 return {rehearsal,review:communityReviewEnabled(env)&&!instant};
}

// Screen bounded public fields only. Keep the original text for publication.
// Whole tokens avoid substring matches in food names such as "shiitake".
const abusiveTerms=new Set([
 'fuck','fucker','fucking','motherfucker','asshole','bitch','bullshit','dickhead',
 'chutiya','chutiye','chutiyaa','madarchod','bhenchod','behenchod','bahanchod','bhosdike',
 'चूतिया','चुतिया','चूतिये','मादरचोद','बहनचोद','भोसड़ीके'
]);
const substitutions={'0':'o','1':'i','3':'e','4':'a','5':'s','7':'t','@':'a','$':'s'};
export function allowsCommunityText(value){
 const clean=value.normalize('NFKC').toLowerCase().replace(/[\p{Cf}\uFE00-\uFE0F]/gu,'');
 const words=clean.replace(/[013457@$]/g,c=>substitutions[c]).replace(/[^\p{L}\p{M}\p{N}]+/gu,' ').trim();
 if(!words)return value===''||clean.trim().length>0;
 if(/(?:^| )(?:kill yourself|i will kill you|go die|मादर चोद|बहन चोद|behen chod|madar chod)(?: |$)/u.test(words))return false;
 // Catch separated letters (f.u.c.k) without joining ordinary phrases.
 const tokens=words.replace(/(?:^| )([a-z](?: [a-z]){2,})(?= |$)/g,(_,letters)=>' '+letters.replaceAll(' ',''));
 return !tokens.split(' ').some(word=>abusiveTerms.has(word));
}
