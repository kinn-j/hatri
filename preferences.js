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
  async function runPrivatePilot({getToken,readSource,stillCurrent,fetcher,write=false}) {
    function guard(){if(!stillCurrent())throw Error('account_changed');}
    async function request(method,body){
      guard();
      const token=await getToken();guard();
      if(typeof token!=='string'||!token)throw Error('unauthorized');
      const controller=new AbortController(), timer=setTimeout(()=>controller.abort(),10000);
      try {
        const response=await fetcher(pilotURL,{method,headers:{Authorization:'Bearer '+token,...(body?{'Content-Type':'application/json'}:{})},
          credentials:'omit',cache:'no-store',redirect:'error',signal:controller.signal,...(body?{body:JSON.stringify(body)}:{})});
        guard();
        if(!response.ok)throw Error(response.status===409?'revision_conflict':response.status===403?'pilot_forbidden':response.status===401?'unauthorized':'pilot_unavailable');
        const result=await response.json();guard();return result;
      }finally{clearTimeout(timer);}
    }
    function validateRemote(data){
      if(!isMap(data)||!Number.isSafeInteger(data.revision)||data.revision<0||
         (data.revision===0?data.preferences!==null:!isMap(data.preferences)))throw Error('invalid_reply');
      return data;
    }
    async function source(){guard();const value=await readSource();guard();return pilotSource(value);}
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
    const publish=s=>{status=s;onStatus(s);};
    function arm(delay=15000){
      if(stopped||running||!dirty||timer!==null)return;
      if(!online()){publish('offline');return;}
      publish('queued');
      timer=schedule(()=>{timer=null;void attempt();},Math.max(delay,last+60000-now(),0));
    }
    async function attempt(){
      if(stopped||running||!dirty)return;
      if(!online()){publish('offline');return;}
      dirty=false;running=true;last=now();publish('syncing');
      try{
        const result=await run();
        if(stopped)return;
        if(result.status==='matched'){retries=0;publish('matched');}
        else if(result.status==='source_changed'){dirty=true;if(++retries>2){dirty=false;publish('paused');}else publish('retry');}
        else{dirty=false;publish('paused');}
      }catch(error){
        if(stopped)return;
        if(['pilot_forbidden','unauthorized','account_changed','source_invalid','source_missing','invalid_reply'].includes(error?.message)){
          stopped=true;dirty=false;publish('blocked');
        }else if(++retries<=2){dirty=true;publish('retry');}
        else{dirty=false;publish('paused');}
      }finally{
        running=false;
        if(!stopped&&dirty)arm(retries?60000:15000);
        else publish(status);
      }
    }
    return {
      request(){if(stopped)return;if(!running&&!dirty)retries=0;dirty=true;arm();},
      wake(){if(stopped||running||!dirty)return;if(timer!==null){cancel(timer);timer=null;}arm(0);},
      stop(){stopped=true;dirty=false;if(timer!==null)cancel(timer);timer=null;publish('stopped');},
      get status(){return status;},get running(){return running;},get stopped(){return stopped;}
    };
  }

  return {copy, equal, isMap, merge, values, runPrivatePilot, createPrivateBackupQueue};
})();
