// Exact origins only. Retain the former Pages address during the domain cutover.
export const IOS_ORIGIN='capacitor://android.hatri.app';
export const ANDROID_ORIGIN='https://android.hatri.app';
export const isNativeOrigin=origin=>origin===ANDROID_ORIGIN||origin===IOS_ORIGIN;
export const iosOriginEnabled=env=>env?.IOS_NATIVE_ENABLED==='1'&&env?.IOS_NATIVE_RELEASE_VERIFIED==='1';
const origins=new Set(['https://kinn-j.github.io','https://hatri.app','https://www.hatri.app']);
// Enable only after the owned native origin and signed-device rollout are verified.
export const isHatriOrigin=(origin,env)=>origins.has(origin)||(env?.ANDROID_NATIVE_ENABLED==='1'&&origin===ANDROID_ORIGIN)||(iosOriginEnabled(env)&&origin===IOS_ORIGIN);

// Both native platforms must meet the same moderation and erasure conditions.
// Instant publishing requires an explicit production binding. A build default
// alone cannot open native access or change rehearsal admission.
export const communityPolicyConfigured=env=>env?.PRODUCTION_COMMUNITY_REVIEW==='1'||
  (!env?.HATRI_REHEARSAL_DEPLOYMENT&&env?.EXPLORE_INSTANT_PHOTOS==='1');
const communitySafetyEnabled=env=>env?.PRODUCTION_COMMUNITY_BLOCKING==='1'&&communityPolicyConfigured(env)&&env?.PRODUCTION_KITCHEN_ERASURE==='1'&&env?.PRODUCTION_LEGACY_RETIRED==='1'&&env?.PRIVATE_PREFERENCES_PILOT!=='1';
export const iosCommunityEnabled=env=>iosOriginEnabled(env)&&env?.IOS_NATIVE_COMMUNITY_ENABLED==='1'&&communitySafetyEnabled(env);
export const androidCommunityEnabled=env=>env?.ANDROID_NATIVE_ENABLED==='1'&&env?.ANDROID_NATIVE_COMMUNITY_ENABLED==='1'&&communitySafetyEnabled(env);
export const isHatriCommunityOrigin=(origin,env)=>isHatriOrigin(origin,env)&&(origin!==IOS_ORIGIN||iosCommunityEnabled(env))&&(origin!==ANDROID_ORIGIN||androidCommunityEnabled(env));
