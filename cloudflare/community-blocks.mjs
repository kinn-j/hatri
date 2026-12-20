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
