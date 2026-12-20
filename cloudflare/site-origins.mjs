// Exact origins only. Retain the former Pages address during the domain cutover.
export const IOS_ORIGIN='capacitor://android.hatri.app';
export const iosOriginEnabled=env=>env?.IOS_NATIVE_ENABLED==='1'&&env?.IOS_NATIVE_RELEASE_VERIFIED==='1';
const origins=new Set(['https://kinn-j.github.io','https://hatri.app','https://www.hatri.app']);
// Enable only after the owned native origin and signed-device rollout are verified.
export const isHatriOrigin=(origin,env)=>origins.has(origin)||(env?.ANDROID_NATIVE_ENABLED==='1'&&origin==='https://android.hatri.app')||(iosOriginEnabled(env)&&origin===IOS_ORIGIN);

// Community in native builds remains disabled until verified terms, blocking,
// moderation and account-erasure safeguards are available. Web stays unchanged.
export const isHatriCommunityOrigin=(origin,env)=>isHatriOrigin(origin,env)&&origin!==IOS_ORIGIN&&(origin!=='https://android.hatri.app'||env?.ANDROID_NATIVE_COMMUNITY_ENABLED==='1');
