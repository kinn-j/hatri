// Exact origins only. Retain the former Pages address during the domain cutover.
const origins=new Set(['https://kinn-j.github.io','https://hatri.app','https://www.hatri.app']);
// Enable only after the owned native origin and signed-device rollout are verified.
export const isHatriOrigin=(origin,env)=>origins.has(origin)||(env?.ANDROID_NATIVE_ENABLED==='1'&&origin==='https://android.hatri.app');
