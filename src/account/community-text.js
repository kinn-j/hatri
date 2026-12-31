// Pure shared policy. The app checks drafts for immediate feedback. The Worker
// repeats the check on the submitted fields, independently of client or consent.
// Normalize only a comparison copy. Never log or return the matched fragment.
const lookalikes = {
  'а':'a','е':'e','і':'i','о':'o','р':'p','с':'c','у':'y','х':'x','к':'k','һ':'h','ѕ':'s','ј':'j',
  'α':'a','ε':'e','ι':'i','ο':'o','υ':'u','κ':'k','χ':'x','ı':'i'
};
function normalize(value) {
  return value.normalize('NFKD').toLowerCase()
    .replace(/[\p{Cf}\p{Default_Ignorable_Code_Point}\u0300-\u036f\u20d0-\u20ff]/gu,'')
    .replace(/[аеіорсухкһѕјαειουκχı]/gu,c=>lookalikes[c]);
}

const englishDigits = ['zero','one','two','three','four','five','six','seven','eight','nine'];
const joinedDigits = new RegExp('^(?:'+englishDigits.join('|')+'){2,}$');
const digitPattern = new RegExp(englishDigits.join('|'),'g');
const digitWords = new Set([
  ...englishDigits,'oh',
  'शून्य','जीरो','ज़ीरो','एक','दो','तीन','चार','पाँच','पांच','छह','छः','सात','आठ','नौ',
  'shunya','sunya','ek','do','teen','tin','char','chaar','panch','paanch','chhe','che','saat','sath','aath','ath','nau'
].map(normalize));

// Count a *run* of digits, not the entire post. Units and other words end a
// run, so a recipe can contain many measurements. Punctuation, spaces, emoji
// and formatting marks cannot split a phone number into acceptable fragments.
function containsPhone(text) {
  let digits=0, similar=0, multiplier=1;
  for (const part of text.match(/\p{Nd}+|[\p{L}\p{M}]+/gu)||[]) {
    if (/^\p{Nd}/u.test(part)) {
      digits+=Array.from(part).length+multiplier-1;
    } else if (digitWords.has(part)) {
      digits+=multiplier;
    } else if (joinedDigits.test(part)) {
      digits+=part.match(digitPattern).length;
    } else if (part!=='oil' && /^[oil]+$/.test(part)) {
      similar+=part.length;
    } else if (part==='double'||part==='triple'||part==='डबल'||part==='ट्रिपल') {
      multiplier=part==='double'||part==='डबल'?2:3;
      continue;
    } else {
      digits=0;similar=0;
    }
    if (digits>=7 || (digits>=4 && digits+similar>=7)) return true;
    multiplier=1;
  }
  return false;
}

const collapse = text=>text.replace(/([a-z])\1+/g,'$1');
const terms = new Set([
  'fuck','fck','fuk','fuking','fuckers','fucks','fucked','fucker','fucking','fuckin','fuckoff','fuckyou','youfuck',
  'motherfucker','motherfucking','motherfckr','asshole','assholes','bitch','bitches','bitching',
  'bullshit','shit','shitty','dickhead','dick','cunt','bastard','bastards','whore','slut','pussy',
  'porn','porno','nudes','send nudes','sexting','suck my dick','cocksucker','nigger','faggot','retard',
  'kill yourself','i will kill you','ill kill you','kill you','go die','go kill yourself','kys',
  'chutiya','chutiye','chutiyapa','chutiyon','chutiyo','chutiyein','chutya','chutiyap','chutiyagiri',
  'madarchod','madarchodika','madarchot','madarchodke','mdrchd','maderchod','madharchod','madrchod',
  'bhenchod','behenchod','bahanchod','benchod','bhenchot','behnchod','bhnchod','bhnchd',
  'bhosdike','bhosdiwale','bhosdiwala','bhosadike','bhosda','bhosadi','bsdk','mc','bc','bkl',
  'gandu','gandhu','gandmar','gandmara','lund','lodu','loda','lauda','lavda','lawda',
  'randi','randike','harami','haramkhor','haramzada','haramzade','saala','saali','kamina','kamine','kameena','kameene',
  'maa ki chut','teri maa ki','behen ki lodi','mar ja','mar jao','jaan se maar dunga',
  'चूतिया','चुतिया','चूतिये','चुतिये','चूतिए','चुतिए','चुतियापा','चूतियापा',
  'मादरचोद','मादरचोड़','बहनचोद','बहिनचोद','भेनचोद','भोसड़ीके','भोसडीके','भोसड़िका','भोसड़ीवाले',
  'गांडू','गाँडू','लौड़ा','लंड','रंडी','हरामी','हरामखोर','हरामज़ादा','कमीना','कमीने','साला','साली',
  'माँकीचूत','माकीचूत','मरजा','मरजाओ','जानसेमारदूंगा','जानसेमारदूँगा'
].map(term=>collapse(normalize(term).replaceAll(' ',''))));
const prefixes=new Set();
for (const term of terms) {
  for (let i=1;i<term.length;i++) prefixes.add(term.slice(0,i));
}

// Consider whole words and adjacent fragments only while they form a known
// prefix. This bounds work by the longest rule, even on long, spaced input.
// Never match arbitrary substrings in names like "shiitake" or "chutney".
function containsAbuse(text) {
  const compact=collapse(text);
  // Only these distinctive roots match inside longer words or handles.
  if (/fuck|chutiy[aeo]|madarchod|bhenchod|behenchod|bhosdi|च[ूु]तिय|मादरचोद|बहनचोद/u.test(compact)) return true;
  const words=(compact.match(/[\p{L}\p{M}]+/gu)||[])
    .filter((word,i,parts)=>word.length>1||word!==parts[i-1]);
  for (let i=0;i<words.length;i++) {
    let candidate=words[i];
    for (let j=i;;) {
      if (terms.has(candidate)) return true;
      if (!prefixes.has(candidate)||++j===words.length) break;
      const next=words[j];
      candidate+=candidate.endsWith(next[0])?next.slice(1):next;
    }
  }
  return false;
}

const substitutions={'0':'o','1':'i','3':'e','4':'a','5':'s','7':'t','8':'b','@':'a','$':'s','!':'i','|':'i'};
export function communityTextIssue(value) {
  if (value==='') return null; // Optional caption/credit. Field validators enforce required text.
  if (typeof value!=='string') return 'language';
  const clean=normalize(value);
  if (!clean.trim()||clean.includes('🖕')) return 'language';
  if (containsPhone(clean)) return 'phone';
  // Check natural boundaries *before* interpreting digits as letters. Also
  // fold a version without numeric padding for mixed forms like "chut1ya123".
  if (containsAbuse(clean)||/(?:^|[^a-z])(?:fu?[*#]+k|b[*#]+t?ch|sh?[*#]+t|ch[*#]+i?ya)(?![a-z])/.test(clean)) return 'language';
  if (/[0134578@$!|]/.test(clean)) {
    const fold=text=>text.replace(/[0134578@$!|]/g,c=>substitutions[c]);
    if (containsAbuse(fold(clean))) return 'language';
    if (!/[\p{Nd}!|]/u.test(clean)) return null;
    const unpadded=clean.replace(/[\p{Nd}!|]+/gu,(run,i)=>
      /[\p{L}\p{M}@$]/u.test(clean.charAt(i-1))&&/[\p{L}\p{M}@$]/u.test(clean.charAt(i+run.length))?run:' ');
    if (unpadded!==clean&&containsAbuse(fold(unpadded))) return 'language';
  }
  return null;
}

export const allowsCommunityText=value=>communityTextIssue(value)===null;

export function communityDetailsIssue({dishName,caption,tags}) {
  const fields=[dishName,caption,...tags];
  for (const field of fields) {
    const issue=communityTextIssue(field);
    if (issue) return issue;
  }
  // A caption and the tags below it can also spell a single number or slur.
  return caption||tags.length?communityTextIssue(fields.join(' ')):null;
}
