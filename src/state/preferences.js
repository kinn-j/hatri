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

  // Copy only the explicitly chosen guest's pantry and shopping list. Never
  // replace an existing account kitchen, change settings or sum duplicates.
  function importGuestKitchen(account, guest) {
    const target=copy(account);
    if(!isMap(target?.core)||!isMap(guest))return target;
    const pantry=values(guest.have,value=>value===1||value===true);
    const cart=values(guest.cart,value=>Number.isSafeInteger(value)&&value>0);
    target.core.have={...target.core.have,...pantry};
    target.core.cart={...target.core.cart};
    for(const [id,quantity] of Object.entries(cart)){
      target.core.cart[id]=Math.max(Number(target.core.cart[id])||0,quantity);
    }
    if(Array.isArray(guest.cartMeals)&&Array.isArray(target.core.cartMeals)){
      // Existing account entries win when meal identities overlap.
      target.core.cartMeals=merge([],target.core.cartMeals,guest.cartMeals,'cartMeals');
    }
    return target;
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

  // Account-controlled primary routing; query parameters cannot select storage.
  const primaryEpoch=/^[a-zA-Z0-9_-]{16,80}$/;
  const primaryURL='https://hatri-api.kinjangid09.workers.dev/private/primary';
  function primarySnapshot(value){
    const snapshot=pilotSource(value),core=snapshot.core;
    if(Object.keys(core).sort().join(',')!=='app,cart,cartMeals,cuis,have,hostel,nonveg,savedRecipes,tableSelections'||
       !['app','cart','cuis','have','savedRecipes'].every(k=>isMap(core[k]))||
       !['hostel','nonveg'].every(k=>typeof core[k]==='boolean')||
       !Array.isArray(core.cartMeals)||!Array.isArray(core.tableSelections))throw Error('source_invalid');
    return snapshot;
  }
  function parsePrimaryJournal(raw){
    if(raw===null)return null;
    try{
      const row=JSON.parse(raw);
      if(!isMap(row)||Object.keys(row).sort().join(',')!=='base,epoch,revision,target'||
         typeof row.epoch!=='string'||!primaryEpoch.test(row.epoch)||!Number.isSafeInteger(row.revision)||row.revision<1)throw Error();
      return {epoch:row.epoch,revision:row.revision,base:primarySnapshot(row.base),target:primarySnapshot(row.target)};
    }catch{throw Error('primary_journal_invalid');}
  }
  async function primaryRoute({readControl,cached,deadline=privateDeadline}){
    let control;
    try{control=await deadline(readControl,'route_timeout');}
    catch(e){
      // Compatibility before the new rules are deployed. The server write
      // fence remains decisive; never fall back for a known primary account.
      if(e?.code==='permission-denied'){
        if(cached)throw Error('primary_route_review');
        return {backend:'firebase'};
      }
      if(cached&&['route_timeout','unavailable','deadline-exceeded'].includes(e?.code||e?.message))
        return {backend:'primary',epoch:cached.epoch,offline:true};
      throw e;
    }
    if(control===null){
      if(cached)throw Error('primary_route_review');
      return {backend:'firebase'};
    }
    if(!isMap(control)||Object.keys(control).sort().join(',')!=='epoch,mode'||control.mode!=='frozen'||
       typeof control.epoch!=='string'||!primaryEpoch.test(control.epoch)||(cached&&cached.epoch!==control.epoch))
      throw Error('primary_route_review');
    return {backend:'primary',epoch:control.epoch,offline:false};
  }
  // A single active primary tab protects the shared account-scoped journal.
  // Independent devices remain concurrent through the server revision CAS.
  async function acquirePrimaryLease(locks,uid){
    if(!locks||typeof locks.request!=='function')throw Error('primary_lock_unsupported');
    return new Promise((resolve,reject)=>{
      let completion;
      try{
        completion=Promise.resolve(locks.request('hatri-primary:'+uid,{mode:'exclusive',ifAvailable:true},lock=>{
          if(!lock){reject(Error('primary_tab_busy'));return;}
          // Resolving the held callback only starts release. The Web Locks
          // request promise settles after the manager has actually released it.
          return new Promise(unlock=>resolve(()=>{
            unlock();
            return completion;
          }));
        }));
        completion.catch(reject);
      }catch(e){reject(e);}
    });
  }
  function createPrimaryClient({getToken,stillCurrent,fetcher,deadline=privateDeadline,epoch,epochBound=false,onEpochBound=()=>{},production=false}){
    let bound=!production&&epochBound;
    const guard=()=>{if(!stillCurrent())throw Error('account_changed');};
    const errors=new Set(['apple_revocation_required','primary_disabled','primary_read_only','firebase_not_frozen','freeze_unverified','primary_epoch_or_data_invalid','already_seeded','source_missing','source_unverified','invalid_body','primary_seed_storage_failed','recent_sign_in_required','primary_not_seeded','revision_conflict','write_paced','account_check_failed','invalid_preferences','payload_too_large','unauthorized','forbidden','primary_unavailable','primary_fence_missing','primary_fence_closed','primary_epoch_required','primary_epoch_mismatch','primary_daily_budget','kitchen_erased','recovery_requires_read_mode','recovery_requires_closed_fence']);
    async function request(method,body,recovery=false){
      guard();const token=await deadline(getToken,'token_timeout');guard();
      if(typeof token!=='string'||!token)throw Error('unauthorized');
      // Headerless requests preserve compatibility with the currently deployed
      // legacy Worker. Only an explicit no-mutation challenge permits a retry.
      for(let attempt=0;attempt<2;attempt++){
        guard();
        if(bound&&(typeof epoch!=='string'||!primaryEpoch.test(epoch)))throw Error('primary_epoch_mismatch');
        const controller=new AbortController();
        try{
          const response=await deadline(()=>fetcher((production?primaryURL.replace(/\/primary$/,'/kitchen'):primaryURL)+(recovery?'/recovery':''),{method,headers:{Authorization:'Bearer '+token,...(body?{'Content-Type':'application/json'}:{}),...(bound?{'X-Hatri-Primary-Epoch':epoch}:{})},
            credentials:'omit',cache:'no-store',redirect:'error',signal:controller.signal,...(body?{body:JSON.stringify(body)}:{})}),'worker_timeout');
          guard();const data=await deadline(()=>response.json(),'worker_timeout');guard();
          if(!response.ok){
            if(!production&&!bound&&response.status===409&&data?.error==='primary_epoch_required'&&typeof epoch==='string'&&primaryEpoch.test(epoch)){
              bound=true;onEpochBound();continue;
            }
            throw Error(errors.has(data?.error)?data.error:response.status===401?'unauthorized':'primary_unavailable');
          }
          return data;
        }finally{controller.abort();}
      }
      throw Error('primary_epoch_required');
    }
    async function read(minRevision=0){
      const row=await request('GET');
      if(!isMap(row)||!Number.isSafeInteger(row.revision)||row.revision<minRevision||
         (row.revision===0?row.preferences!==null:!isMap(row.preferences)))throw Error('invalid_reply');
      return {revision:row.revision,preferences:row.revision?primarySnapshot(row.preferences):null};
    }
    async function sync({base,target,revision,confirmed=false}){
      const before=primarySnapshot(base),changed=primarySnapshot(target);
      // Only an exact, online server baseline may skip the preliminary GET.
      // A concurrent device wins the revision check. Re-read and merge once.
      if(production&&confirmed&&Number.isSafeInteger(revision)&&revision>0&&!equal(before,changed)){
        try{
          const saved=await request('PUT',{expectedRevision:revision,preferences:changed});
          if(saved?.revision!==revision+1)throw Error('invalid_reply');
          return {revision:saved.revision,preferences:changed};
        }catch(error){
          if(error.message!=='revision_conflict')throw error;
        }
      }
      const latest=await read(revision);
      if(!latest.revision)throw Error('primary_not_seeded');
      const merged=primarySnapshot(merge(before,changed,latest.preferences));
      if(equal(merged,latest.preferences))return latest;
      // An ambiguous response leaves the durable caller journal intact.
      // Every new attempt reads the current server revision before merging.
      const result=await request('PUT',{expectedRevision:latest.revision,preferences:merged});
      if(result?.revision!==latest.revision+1)throw Error('invalid_reply');
      return {revision:result.revision,preferences:merged};
    }
    async function seed(){
      const result=await request('POST');
      if(!Number.isSafeInteger(result?.revision)||result.revision<1||(!production&&result.revision!==1))throw Error('invalid_reply');
      return read(result.revision);
    }
    async function recoveryCheck(epoch){
      if(production)throw Error('primary_unavailable');
      const result=await request('GET',undefined,true);
      if(!isMap(result)||result.epoch!==epoch||result.fence!=='closed'||typeof result.matches!=='boolean'||!Number.isSafeInteger(result.revision)||result.revision<1)throw Error('invalid_reply');
      return {revision:result.revision,matches:result.matches};
    }
    async function erase(){
      if(!production)throw Error('primary_unavailable');
      const result=await request('DELETE');
      if(!isMap(result)||result.erased!==true)throw Error('invalid_reply');
      return true;
    }
    return {read,sync,seed,recoveryCheck,erase};
  }
  return {copy, equal, isMap, merge, values, importGuestKitchen, runPrivatePilot, createPrivateBackupQueue, runPrimaryRehearsal, primarySnapshot, parsePrimaryJournal, primaryRoute, acquirePrimaryLease, createPrimaryClient};
})();
