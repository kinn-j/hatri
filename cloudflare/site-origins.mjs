// Exact origins only. Retain the former Pages address during the domain cutover.
const origins=new Set(['https://kinn-j.github.io','https://hatri.app','https://www.hatri.app']);
export const isHatriOrigin=origin=>origins.has(origin);
