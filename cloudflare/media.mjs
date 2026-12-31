import {allowsCommunityText} from './community-blocks.mjs';
import {isHatriCommunityOrigin} from './site-origins.mjs';
// Private R2 video storage. Public reads are mediated by the D1 publication
// record; no public bucket or signed write URLs are exposed.
import {readReelDuration} from '../functions/reel-duration.mjs';

export const MEDIA_PATH='/community/reels';
const ID=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/;
const TYPES=new Set(['video/mp4','video/webm','video/quicktime']);
const DAY=86400000, MAX=100*1024*1024;
const objectKey=id=>'reels/'+id;
const isMap=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
const exact=(v,keys)=>isMap(v)&&Object.keys(v).sort().join(',')===keys;
function text(v,max,required=false){
  if(typeof v!=='string'||v!==v.trim()||v.length>max||(required&&!v))throw Error('invalid_body');
  return v;
}
function fields(v){
  const title=text(v.title,80,true),recipeName=text(v.recipeName,140,true),caption=text(v.caption,240),credit=text(v.credit,40);
  if(/[\x00-\x1f\x7f<>]/.test(recipeName))throw Error('invalid_body');
  const values=[title,recipeName,caption,credit];
  if(!values.every(allowsCommunityText))throw Error('invalid_body');
  return values;
}
// WebVTT timestamps contain many digits. Ignore only the timing syntax, keeping
// cue content, identifiers and settings subject to the same public text rules.
function allowsSubtitles(value){
  return allowsCommunityText(value.replace(/^(?:\d{2,}:)?\d{2}:\d{2}\.\d{3}[ \t]+-->[ \t]+(?:\d{2,}:)?\d{2}:\d{2}\.\d{3}(?=\s|$)/gm,' '));
}
function draft(v){
  const base=fields(v),subtitles=text(v.subtitles,24576);
  if(!allowsSubtitles(subtitles)||!TYPES.has(v.contentType)||!Number.isSafeInteger(v.sizeBytes)||v.sizeBytes<1||v.sizeBytes>MAX||
     !['en','hi'].includes(v.subtitleLanguage)||new TextEncoder().encode(subtitles).length>24576||
     (subtitles&&!/^WEBVTT(?:[ \t][^\r\n]*)?\r?\n/.test(subtitles)))throw Error('invalid_body');
  return [...base,subtitles,v.subtitleLanguage,v.contentType,v.sizeBytes];
}
export function videoHeader(data,type){
  if(data.byteLength<16)return false;
  const view=new DataView(data.buffer,data.byteOffset,data.byteLength),ascii=(a,b)=>String.fromCharCode(...data.subarray(a,b));
  if(type==='video/webm'){
    if(view.getUint32(0)!==0x1a45dfa3)return false;
    const tag=[0x42,0x82,0x84,0x77,0x65,0x62,0x6d];
    for(let i=4;i<=data.length-tag.length;i++)if(tag.every((v,j)=>data[i+j]===v))return true;
    return false;
  }
  const size=view.getUint32(0),atom=ascii(4,8);
  if(type==='video/quicktime'&&size>=8&&['moov','mdat','wide'].includes(atom))return true;
  if(atom!=='ftyp'||size<16||size>data.length)return false;
  const brands=[ascii(8,12)];
  for(let i=16;i+4<=size;i+=4)brands.push(ascii(i,i+4));
  return type==='video/quicktime'?brands.includes('qt  '):brands.some(b=>/^(?:iso[m2-9]|mp4[12]|avc1|dash|M4V |MSNV|cmf[cs])$/.test(b));
}
export function mediaRange(header,size){
  if(header===null)return null;
  const match=/^bytes=(\d{0,12})-(\d{0,12})$/.exec(header);
  if(!match||(!match[1]&&!match[2]))throw Error('range');
  let start,end;
  if(!match[1]){
    const suffix=Number(match[2]);if(!suffix)throw Error('range');
    start=Math.max(0,size-suffix);end=size-1;
  }else{
    start=Number(match[1]);end=match[2]?Math.min(size-1,Number(match[2])):size-1;
  }
  if(start>=size||end<start)throw Error('range');
  return {offset:start,length:end-start+1};
}
export async function cleanupMedia(env,now=Date.now()){
  if(env?.PRODUCTION_MEDIA!=='1'||!env.MEDIA)return;
  const db=env.DB;
  await db.prepare("DELETE FROM hatri_media WHERE id IN (SELECT id FROM hatri_media WHERE status='uploading' AND expires_at<? LIMIT 100)").bind(now).run();
  const {results=[]}=await db.prepare("SELECT id FROM hatri_media_garbage WHERE not_before<=? ORDER BY not_before LIMIT 100").bind(now).all();
  for(const {id} of results){
    if(!ID.test(id))continue;
    try{
      await env.MEDIA.delete(objectKey(id));
      await db.prepare("DELETE FROM hatri_media_garbage WHERE id=? AND not_before<=?").bind(id,now).run();
    }catch{/* Durable queue retains failed deletions for the next run. */}
  }
}
export async function mediaResponse(request,env,url,headers,{verifyToken,accountCheck,boundedJson,claimsFor,validateDuration=readReelDuration}){
  const origin=request.headers.get('Origin');
  headers.Vary='Origin';
  if(isHatriCommunityOrigin(origin,env))headers['Access-Control-Allow-Origin']=origin;
  const reply=(body,status=200)=>new Response(JSON.stringify(body),{status,headers});
  if(origin&&!isHatriCommunityOrigin(origin,env))return reply({error:'forbidden'},403);
  if(env?.PRODUCTION_MEDIA!=='1'||!env.MEDIA)return reply({error:'media_disabled'},503);
  const path=url.pathname===MEDIA_PATH?null:url.pathname.slice(MEDIA_PATH.length+1).split('/');
  if(path&&(!ID.test(path[0])||path.length!==2||!['upload','media'].includes(path[1])))return reply({error:'not_found'},404);
  if(request.method==='OPTIONS'){
    const method=request.headers.get('Access-Control-Request-Method'),allowed=path?(path[1]==='upload'?['PUT']:['GET','HEAD']):['GET','POST'];
    const requested=(request.headers.get('Access-Control-Request-Headers')||'').toLowerCase().split(',').map(s=>s.trim()).filter(Boolean);
    if(!isHatriCommunityOrigin(origin,env)||!allowed.includes(method)||requested.some(h=>!['authorization','content-type','range'].includes(h)))return reply({error:'forbidden'},403);
    return new Response(null,{status:204,headers:{...headers,'Access-Control-Allow-Methods':allowed.join(', '),'Access-Control-Allow-Headers':'Authorization, Content-Type, Range','Access-Control-Max-Age':'300'}});
  }
  const stmt=(sql,...args)=>env.DB.prepare(sql).bind(...args);
  const get=id=>stmt('SELECT * FROM hatri_media WHERE id=?',id).first();
  // Public video bytes: only published immutable objects; no fallback on deletion.
  if(path?.[1]==='media'){
    if(!['GET','HEAD'].includes(request.method)||url.search)return reply({error:'invalid_request'},400);
    try{
      const row=await get(path[0]);
      if(!row||row.status!=='published')return reply({error:'not_found'},404);
      let range;try{range=mediaRange(request.headers.get('Range'),row.size_bytes);}catch{return new Response(null,{status:416,headers:{...headers,'Content-Range':'bytes */'+row.size_bytes}});}
      const obj=request.method==='HEAD'?await env.MEDIA.head(objectKey(row.id)):
        await env.MEDIA.get(objectKey(row.id),{onlyIf:{etagMatches:row.etag},...(range?{range}:{})});
      if(!obj||obj.etag!==row.etag||obj.size!==row.size_bytes||(request.method==='GET'&&!obj.body))return reply({error:'not_found'},404);
      const mediaHeaders={...headers,'Content-Type':row.content_type,'X-Content-Type-Options':'nosniff','Accept-Ranges':'bytes','Content-Length':String(range?.length??row.size_bytes),'Access-Control-Expose-Headers':'Content-Range, Content-Length, Accept-Ranges'};
      if(range)mediaHeaders['Content-Range']='bytes '+range.offset+'-'+(range.offset+range.length-1)+'/'+row.size_bytes;
      return new Response(request.method==='HEAD'?null:obj.body,{status:range?206:200,headers:mediaHeaders});
    }catch{return reply({error:'media_unavailable'},503);}
  }
  if(path?request.method!=='PUT':!['GET','POST'].includes(request.method))return reply({error:'method_not_allowed'},405);
  const raw=request.headers.get('Authorization'),token=/^Bearer ([A-Za-z0-9_.-]+)$/i.exec(raw||'')?.[1];
  let identity=null,claims;
  if(raw!==null||request.method!=='GET'){
    try{identity=await verifyToken(token);claims=claimsFor(token);}catch{return reply({error:'unauthorized'},401);}
  }
  const uid=identity?.uid||'';
  try{
    if(request.method==='GET'){
      const q=url.searchParams;
      if([...q.keys()].some(k=>!['mine','id','limit','offset'].includes(k)||q.getAll(k).length!==1))return reply({error:'invalid_query'},400);
      const mine=q.get('mine'),id=q.get('id'),limit=q.get('limit')??'30',offset=q.get('offset')??'0';
      if((mine!==null&&mine!=='1')||(id!==null&&(!ID.test(id)||[...q.keys()].some(k=>k!=='id')))||!/^\d{1,2}$/.test(limit)||Number(limit)<1||Number(limit)>30||!/^\d{1,4}$/.test(offset)||Number(offset)>1000)return reply({error:'invalid_query'},400);
      if(mine&&(!identity||identity.provider==='anonymous'))return reply({error:'registered_account_required'},403);
      const filter=id?' AND id=?':mine?' AND uid=?':'',args=id?[id]:mine?[uid]:[];
      const {results=[]}=await stmt("SELECT id,title,recipe_name AS recipeName,caption,credit,subtitles,subtitle_language AS subtitleLanguage,published_at AS publishedAt,(uid=?) AS owner FROM hatri_media WHERE status='published'"+filter+" ORDER BY published_at DESC,id DESC LIMIT ? OFFSET ?",uid,...args,id?1:Number(limit)+1,Number(offset)).all();
      const next=!id&&results.length>Number(limit)&&Number(offset)+Number(limit)<=1000?Number(offset)+Number(limit):null;
      return reply({items:results.slice(0,Number(limit)).map(r=>({...r,owner:!!r.owner,version:2,status:'published',url:MEDIA_PATH+'/'+r.id+'/media'})),next});
    }
    if(url.search)return reply({error:'invalid_query'},400);
    if(!identity||identity.provider==='anonymous')return reply({error:'registered_account_required'},403);
    if(await stmt('SELECT 1 AS erased FROM hatri_kitchen_erasure WHERE uid=?',uid).first())return reply({error:'kitchen_erased'},410);
    if(await accountCheck(token,uid,claims.auth_time,env.FIREBASE_WEB_API_KEY)!==true)return reply({error:'account_check_failed'},403);
    if(path){
      const row=await get(path[0]);
      if(!row||row.uid!==uid)return reply({error:'not_found'},404);
      if(row.status!=='uploading'||row.expires_at<Date.now())return reply({error:'upload_expired'},409);
      // The browser supplies Content-Length; reject ambiguous or oversized bodies.
      if(request.headers.get('Content-Type')!==row.content_type||request.headers.get('Content-Length')!==String(row.size_bytes)||!request.body)return reply({error:'invalid_body'},400);
      const obj=await env.MEDIA.put(objectKey(row.id),request.body,{onlyIf:{etagDoesNotMatch:'*'},httpMetadata:{contentType:row.content_type}});
      const saved=obj||await env.MEDIA.head(objectKey(row.id));
      if(!saved||saved.size!==row.size_bytes||saved.httpMetadata?.contentType!==row.content_type)return reply({error:'upload_invalid'},409);
      const current=await get(row.id);
      if(!current||current.uid!==uid||current.status!=='uploading')return reply({error:'upload_expired'},409);
      return reply({uploaded:true});
    }
    let body;try{body=await boundedJson(request);}catch{return reply({error:'invalid_body'},400);}
    if(!isMap(body))return reply({error:'invalid_body'},400);
    const action=body.action;
    if(action==='start'){
      if(!exact(body,'action,caption,contentType,credit,recipeName,sizeBytes,subtitleLanguage,subtitles,title'))return reply({error:'invalid_body'},400);
      const values=draft(body),now=Date.now(),day=Math.floor(now/DAY);
      const budget=async(scope,cap,pace)=>stmt("INSERT INTO hatri_media_budget(scope,day,used,last_at) VALUES(?,?,1,?) ON CONFLICT(scope) DO UPDATE SET day=excluded.day,used=CASE WHEN hatri_media_budget.day<excluded.day THEN 1 ELSE hatri_media_budget.used+1 END,last_at=excluded.last_at WHERE (hatri_media_budget.day<excluded.day OR (hatri_media_budget.day=excluded.day AND hatri_media_budget.used<?)) AND hatri_media_budget.last_at<=?",scope,day,now,cap,now-pace).run();
      if((await budget('user:'+uid,5,30000)).meta?.changes!==1||(await budget('global',100,0)).meta?.changes!==1)return reply({error:'media_daily_budget'},429);
      const id=crypto.randomUUID(),expires=now+15*60000;
      await stmt("INSERT INTO hatri_media(id,uid,status,title,recipe_name,caption,credit,subtitles,subtitle_language,content_type,size_bytes,created_at,expires_at) VALUES(?,?,'uploading',?,?,?,?,?,?,?,?,?,?)",id,uid,...values,now,expires).run();
      return reply({id,upload:MEDIA_PATH+'/'+id+'/upload',expires});
    }
    if(!ID.test(body.id||''))return reply({error:'invalid_body'},400);
    const row=await get(body.id);
    if(action==='report'){
      if(!exact(body,'action,id,reason')||!['spam','harmful','privacy','copyright','other'].includes(body.reason))return reply({error:'invalid_body'},400);
      if(!row||row.status!=='published')return reply({error:'not_found'},404);
      await stmt('INSERT INTO hatri_media_reports(id,uid,reason,created_at) VALUES(?,?,?,?) ON CONFLICT(id,uid) DO NOTHING',row.id,uid,body.reason,Date.now()).run();
      return reply({reported:true});
    }
    const moderator=action==='hide'&&claims.reelModerator===true;
    if(action==='hide'&&!moderator)return reply({error:'forbidden'},403);
    if(!row)return ['cancel','delete','hide'].includes(action)&&exact(body,'action,id')?reply({removed:true}):reply({error:'not_found'},404);
    if(row.uid!==uid&&!moderator)return reply({error:'forbidden'},403);
    if(action==='cancel'||action==='delete'||action==='hide'){
      if(!exact(body,'action,id')||(action==='cancel'&&row.status!=='uploading')||(action==='hide'&&row.status!=='published'))return reply({error:'invalid_body'},400);
      // Immediate public removal; physical deletion is retried from D1.
      await stmt("DELETE FROM hatri_media WHERE id=? AND uid=?"+(action==='cancel'?" AND status='uploading'":''),row.id,row.uid).run();
      return reply({removed:true});
    }
    if(action==='edit'){
      if(!exact(body,'action,caption,credit,id,recipeName,title')||row.status!=='published')return reply({error:'invalid_body'},400);
      await stmt("UPDATE hatri_media SET title=?,recipe_name=?,caption=?,credit=? WHERE id=? AND uid=? AND status='published'",...fields(body),row.id,uid).run();
      return reply({id:row.id});
    }
    if(action!=='publish'||!exact(body,'action,id'))return reply({error:'invalid_body'},400);
    if(row.status==='published')return reply({id:row.id});
    if(row.expires_at<Date.now())return reply({error:'upload_expired'},409);
    const obj=await env.MEDIA.head(objectKey(row.id));
    if(!obj||obj.size!==row.size_bytes||obj.httpMetadata?.contentType!==row.content_type)return reply({error:'upload_invalid'},409);
    let reads=0,bytes=0;
    const read=async(start,end)=>{
      if(!Number.isSafeInteger(start)||!Number.isSafeInteger(end)||start<0||end<=start||end>obj.size||++reads>24||(bytes+=end-start)>16*1024*1024)throw Error('validation_budget');
      const part=await env.MEDIA.get(objectKey(row.id),{onlyIf:{etagMatches:obj.etag},range:{offset:start,length:end-start}});
      if(!part?.body||part.etag!==obj.etag)throw Error('upload_changed');
      const data=new Uint8Array(await part.arrayBuffer());if(data.length!==end-start)throw Error('upload_changed');
      return data;
    };
    try{
      if(!videoHeader(await read(0,Math.min(4096,obj.size)),row.content_type))return reply({error:'upload_invalid'},400);
      const duration=await validateDuration(obj.size,read);
      if(!Number.isFinite(duration)||duration<=0||duration>15)return reply({error:'duration_invalid'},400);
    }catch{return reply({error:'validation_unavailable'},503);}
    const result=await stmt("UPDATE hatri_media SET status='published',published_at=?,etag=? WHERE id=? AND uid=? AND status='uploading' AND expires_at>=?",Date.now(),obj.etag,row.id,uid,Date.now()).run();
    if(result.meta?.changes!==1){
      const current=await get(row.id);
      if(current?.status!=='published'||current.etag!==obj.etag)return reply({error:'upload_expired'},409);
    }
    return reply({id:row.id});
  }catch(e){
    if(e?.message==='invalid_body')return reply({error:'invalid_body'},400);
    if(String(e?.message).includes('media_reservation_denied'))return reply({error:'media_capacity_or_erasure'},409);
    if(String(e?.message).includes('media_update_denied')||String(e?.message).includes('media_report_denied'))return reply({error:'media_conflict'},409);
    return reply({error:'media_unavailable'},503);
  }
}
