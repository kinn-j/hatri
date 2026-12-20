// Exact origins only. Retain the former Pages address during the domain cutover.
export const IOS_ORIGIN='capacitor://android.hatri.app';
export const iosOriginEnabled=env=>env?.IOS_NATIVE_ENABLED==='1'&&env?.IOS_NATIVE_RELEASE_VERIFIED==='1';
const origins=new Set(['https://kinn-j.github.io','https://hatri.app','https://www.hatri.app']);
// Enable only after the owned native origin and signed-device rollout are verified.
export const isHatriOrigin=(origin,env)=>origins.has(origin)||(env?.ANDROID_NATIVE_ENABLED==='1'&&origin==='https://android.hatri.app')||(iosOriginEnabled(env)&&origin===IOS_ORIGIN);

// Keep native community independently gated. The iOS release requires both
// server-side blocking and reviewed-only publication; Android is unchanged.
export const iosCommunityEnabled=env=>iosOriginEnabled(env)&&env?.IOS_NATIVE_COMMUNITY_ENABLED==='1'&&env?.PRODUCTION_COMMUNITY_BLOCKING==='1'&&env?.PRODUCTION_COMMUNITY_REVIEW==='1'&&env?.PRODUCTION_KITCHEN_ERASURE==='1'&&env?.PRODUCTION_LEGACY_RETIRED==='1'&&env?.PRIVATE_PREFERENCES_PILOT!=='1';
export const isHatriCommunityOrigin=(origin,env)=>isHatriOrigin(origin,env)&&(origin!==IOS_ORIGIN||iosCommunityEnabled(env))&&(origin!=='https://android.hatri.app'||env?.ANDROID_NATIVE_COMMUNITY_ENABLED==='1');
