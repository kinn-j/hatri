// Merge only edits made since the last local snapshot. Maps merge per key and
// shopping groups and Table selections merge by their stable item identities.
globalThis.HatriPreferences = (() => {
  const copy = value => value === undefined ? undefined : JSON.parse(JSON.stringify(value));
  const isMap = value => value !== null && typeof value === 'object' && !Array.isArray(value);
  const safeKey = key => key !== '__proto__' && key !== 'constructor' && key !== 'prototype';
  function equal(a, b) {
    if (a === b) return true;
    if (Array.isArray(a) && Array.isArray(b)) return a.length === b.length && a.every((value, i) => equal(value, b[i]));
    if (!isMap(a) || !isMap(b)) return false;
    const keys = Object.keys(a);
    return keys.length === Object.keys(b).length && keys.every(key => Object.hasOwn(b, key) && equal(a[key], b[key]));
  }
  const identity = {
    cartMeals: item => JSON.stringify([item.name, [...new Set(item.ingredients)].sort()]),
    tableSelections: item => item.tableEntryId || 'legacy:' + JSON.stringify(item.kind === 'meal' ? ['meal', item.names.slice().sort()] : ['dish', item.name])
  };

  function merge(before, changed, latest, field = '') {
    if (equal(before, changed)) return copy(latest);
    if (Array.isArray(before) && Array.isArray(changed) && Object.hasOwn(identity, field)) {
      const key = identity[field];
      const index = entries => Object.fromEntries((entries || []).filter(item => item &&
        (field === 'cartMeals' ? Array.isArray(item.ingredients) : item.kind !== 'meal' || Array.isArray(item.names)))
        .map(item => [key(item), item]));
      return Object.values(merge(index(before), index(changed), index(Array.isArray(latest) ? latest : [])));
    }
    if (isMap(before) && isMap(changed)) {
      const result = isMap(latest) ? copy(latest) : {};
      for (const key of new Set([...Object.keys(before), ...Object.keys(changed)])) {
        if (!safeKey(key) || equal(before[key], changed[key])) continue;
        if (Object.hasOwn(changed, key)) result[key] = merge(before[key], changed[key], result[key], key);
        else delete result[key];
      }
      return result;
    }
    return copy(changed);
  }

  function values(value, check) {
    return Object.fromEntries(Object.entries(isMap(value) ? value : {}).filter(([key, entry]) =>
      safeKey(key) && key.length > 0 && key.length <= 160 && check(entry)));
  }

  // One-way pilot only. Firebase remains the source of truth.
  // No local application state is loaded from D1.
  const pilotURL = 'https://hatri-api.kinjangid09.workers.dev/private/preferences';
  function pilotSource(raw) {
    if (!isMap(raw)) throw Error('source_missing');
    const fields = ['choices','core','filters','ratings'];
    if (Object.keys(raw).some(k => k !== 'updatedAt' && !fields.includes(k)) ||
        !fields.every(k => isMap(raw[k]))) throw Error('source_invalid');
    let nodes=0;
    function plain(v,depth=0) {
      if (++nodes>30000 || depth>16) return false;
      if (v===null || typeof v==='boolean') return true;
      if (typeof v==='string') return v.length<=4096;
      if (typeof v==='number') return Number.isFinite(v);
      if (Array.isArray(v)) return v.length<=5000 && v.every(x=>plain(x,depth+1));
      if (!isMap(v) || (Object.getPrototypeOf(v)!==Object.prototype && Object.getPrototypeOf(v)!==null)) return false;
      return Object.entries(v).every(([k,x])=>safeKey(k)&&k.length>0&&k.length<=1024&&plain(x,depth+1));
    }
    const selected=Object.fromEntries(fields.map(k=>[k,raw[k]]));
    if (!plain(selected)) throw Error('source_invalid');
    const detached=copy(selected);
    if (!equal(detached,selected) || new TextEncoder().encode(JSON.stringify({expectedRevision:Number.MAX_SAFE_INTEGER-1,preferences:detached})).byteLength>262144)
      throw Error('source_invalid');
    return detached;
  }
  // Bound waits for non-abortable SDK operations; never continue a timed-out read into a write.
  async function privateDeadline(operation,reason,ms=10000){
    let timer;
    try{return await Promise.race([Promise.resolve().then(operation),new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error(reason)),ms);})]);}
    finally{clearTimeout(timer);}
  }
  async function runPrivatePilot({getToken,readSource,stillCurrent,fetcher,write=false,deadline=privateDeadline}) {
    function guard(){if(!stillCurrent())throw Error('account_changed');}
    async function request(method,body){
      guard();
      let token;
      try{token=await deadline(getToken,'token_timeout');}
      catch(error){
        if(['auth/user-disabled','auth/user-token-expired','auth/invalid-user-token','auth/user-not-found'].includes(error?.code))throw Error('unauthorized');
        throw error;
      }
      guard();
      if(typeof token!=='string'||!token)throw Error('unauthorized');
      const controller=new AbortController(), timer=setTimeout(()=>controller.abort(),10000);
      try {
        const response=await deadline(()=>fetcher(pilotURL,{method,headers:{Authorization:'Bearer '+token,...(body?{'Content-Type':'application/json'}:{})},
          credentials:'omit',cache:'no-store',redirect:'error',signal:controller.signal,...(body?{body:JSON.stringify(body)}:{})}),'worker_timeout');
        guard();
        if(!response.ok)throw Error(response.status===409?'revision_conflict':response.status===403?'pilot_forbidden':response.status===401?'unauthorized':'pilot_unavailable');
        const result=await deadline(()=>response.json(),'worker_timeout');guard();return result;
      }finally{clearTimeout(timer);controller.abort();}
    }
    function validateRemote(data){
      if(!isMap(data)||!Number.isSafeInteger(data.revision)||data.revision<0||
         (data.revision===0?data.preferences!==null:!isMap(data.preferences)))throw Error('invalid_reply');
      return data;
    }
    async function source(){guard();const value=await deadline(readSource,'source_timeout');guard();return pilotSource(value);}
    const remote=validateRemote(await request('GET'));
    const local=await source();
    if(equal(remote.preferences,local))return {status:'matched',revision:remote.revision,changed:false};
    if(!write)return {status:remote.revision===0?'empty':'different',revision:remote.revision,changed:false};
    // Only a fresh server-side Firebase read may be copied. Never write from
    // local device state, and never retry a conflicting revision automatically.
    const response=await request('PUT',{expectedRevision:remote.revision,preferences:local});
    if(response?.revision!==remote.revision+1)throw Error('invalid_reply');
    const verified=validateRemote(await request('GET'));
    if(verified.revision!==response.revision||!equal(verified.preferences,local))throw Error('verification_failed');
    const latest=await source();
    return {status:equal(latest,local)?'matched':'source_changed',revision:verified.revision,changed:true};
  }

  // One in-memory queue per explicitly enabled account session.
  function createPrivateBackupQueue({run,online=()=>true,now=()=>Date.now(),schedule=setTimeout,cancel=clearTimeout,onStatus=()=>{}}){
    let timer=null,dirty=false,running=false,stopped=false,retries=0,last=-Infinity,status='idle';
    let nextAt=null,verifiedAt=null,revision=null,reason=null;
    const known=new Set(['revision_conflict','verification_failed','source_changed','pilot_unavailable','token_timeout','source_timeout','worker_timeout','pilot_forbidden','unauthorized','account_changed','source_invalid','source_missing','invalid_reply']);
    const terminal=new Set(['pilot_forbidden','unauthorized','account_changed','source_invalid','source_missing','invalid_reply']);
    const publish=s=>{status=s;try{onStatus(s);}catch{/* diagnostics cannot stall backup */}};
    function clear(){if(timer!==null)cancel(timer);timer=null;nextAt=null;}
    function arm(delay=5000){
      if(stopped||running||!dirty||timer!==null)return;
      if(!online()){nextAt=null;publish('offline');return;}
      const wait=Math.max(delay,last+60000-now(),0);
      nextAt=now()+wait;
      timer=schedule(()=>{timer=null;nextAt=null;void attempt();},wait);
      publish(retries?'retry':'queued');
    }
    async function attempt(){
      if(stopped||running||!dirty)return;
      if(!online()){publish('offline');return;}
      dirty=false;running=true;last=now();publish('syncing');
      try{
        const result=await run();
        if(stopped)return;
        if(result.status==='matched'){
          retries=0;reason=null;verifiedAt=now();
          revision=Number.isSafeInteger(result.revision)?result.revision:null;
          publish('matched');
        }else if(result.status==='source_changed'){
          reason='source_changed';dirty=true;
          if(++retries>2){dirty=false;publish('paused');}else publish('retry');
        }else{reason='invalid_reply';dirty=false;publish('paused');}
      }catch(error){
        if(stopped)return;
        reason=known.has(error?.message)?error.message:'network_error';
        if(terminal.has(reason)){stopped=true;dirty=false;publish('blocked');}
        else if(++retries<=2){dirty=true;publish('retry');}
        else{dirty=false;publish('paused');}
      }finally{
        running=false;
        if(!stopped&&dirty)arm(retries?60000:5000);
        else publish(status);
      }
    }
    return {
      request(){if(stopped)return;if(!running&&!dirty){retries=0;reason=null;}dirty=true;arm();},
      wake(){if(stopped||running||!dirty)return;clear();arm(0);},
      resume(){if(stopped||running||!dirty||!online())return;if(nextAt===null||now()>=nextAt){clear();arm(0);}},
      stop(){stopped=true;dirty=false;clear();publish('stopped');},
      get status(){return status;},get running(){return running;},get stopped(){return stopped;},
      get diagnostics(){return {nextAt,verifiedAt,revision,reason,retries};}
    };
  }


  // Synthetic rehearsal only. Never hydrate app state or write Firestore.
  async function runPrimaryRehearsal({getToken,stillCurrent,fetcher,erase=false,checkOnly=false,deadline=privateDeadline}){
    if(erase&&checkOnly)throw Error('invalid_rehearsal_mode');
    const guard=()=>{if(!stillCurrent())throw Error('account_changed');};
    guard();const token=await deadline(getToken,'token_timeout');guard();
    if(typeof token!=='string'||!token)throw Error('unauthorized');
    async function call(method,body){
      guard();const controller=new AbortController();
      try{
        const response=await deadline(()=>fetcher('https://hatri-api.kinjangid09.workers.dev/private/rehearsal',{
          method,headers:{Authorization:'Bearer '+token,...(body?{'Content-Type':'application/json'}:{})},
          credentials:'omit',cache:'no-store',redirect:'error',signal:controller.signal,...(body?{body:JSON.stringify(body)}:{})
        }),'worker_timeout');
        guard();
        if(!response.ok){
          if(response.status===410)throw Error('rehearsal_deleted');
          if(response.status===409)throw Error('revision_conflict');
          if(response.status===403){
            let data;
            try{data=await deadline(()=>response.json(),'worker_timeout');}catch{}
            guard();
            const safeReasons=new Set(['key_missing','key_format','key_restricted','key_invalid','api_disabled','lookup_denied','lookup_unavailable','lookup_response_invalid','account_missing','account_mismatch','account_disabled','revocation_metadata_missing','revocation_metadata_invalid','session_revoked','session_invalid','account_check_failed']);
            if(data?.error==='account_check_failed'&&safeReasons.has(data.reason))throw Error(data.reason);
            if(data?.error==='recent_sign_in_required')throw Error('recent_sign_in_required');
            if(data?.error==='forbidden')throw Error('pilot_forbidden');
            throw Error('account_check_failed');
          }
          if(response.status===401)throw Error('unauthorized');
          if(response.status===503){
            let data;
            try{data=await deadline(()=>response.json(),'worker_timeout');}catch{}
            guard();
            if(data?.error==='rehearsal_disabled')throw Error('rehearsal_disabled');
          }
          throw Error('rehearsal_unavailable');
        }
        const result=await deadline(()=>response.json(),'worker_timeout');guard();return result;
      }finally{controller.abort();}
    }
    const read=async()=>{const row=await call('GET');if(!Number.isSafeInteger(row?.revision)||row.revision<0||(row.revision===0?row.preferences!==null:!isMap(row.preferences)))throw Error('invalid_reply');return row;};
    const before=await read();
    // The read-only check must exit before any PUT/DELETE path.
    if(checkOnly)return {status:before.revision===0?'empty':'ready',revision:before.revision};
    if(erase){
      const result=await call('DELETE',{expectedRevision:before.revision});
      if(result?.revision!==before.revision+1)throw Error('invalid_reply');
      try{await read();}catch(e){if(e.message==='rehearsal_deleted')return {status:'deleted',revision:result.revision};throw e;}
      throw Error('verification_failed');
    }
    const synthetic={core:{have:{salt:1},cart:{},cartMeals:[],tableSelections:[],savedRecipes:{},cuis:{},hostel:false,nonveg:false,app:{}},filters:{},choices:{},ratings:{}};
    const baseline=before.preferences||synthetic,changed=copy(baseline);
    if(changed.core.have.water)delete changed.core.have.water;else changed.core.have.water=1;
    const expected=merge(baseline,changed,before.preferences||baseline);
    const result=await call('PUT',{expectedRevision:before.revision,preferences:expected});
    if(result?.revision!==before.revision+1)throw Error('invalid_reply');
    const verified=await read();
    if(verified.revision!==result.revision||!equal(verified.preferences,expected))throw Error('verification_failed');
    return {status:'matched',revision:verified.revision};
  }
  return {copy, equal, isMap, merge, values, runPrivatePilot, createPrivateBackupQueue, runPrimaryRehearsal};
})();
