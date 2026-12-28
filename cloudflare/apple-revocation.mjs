// Apple authorization codes are one-use and short-lived. Exchange on the
// trusted Worker, compare the returned Apple subject with the verified Firebase
// identity, and revoke without storing tokens or logging provider responses.
const encoder=new TextEncoder();
const b64=bytes=>btoa(String.fromCharCode(...bytes)).replace(/=/g,'').replace(/\+/g,'-').replace(/\//g,'_');
const part=value=>b64(encoder.encode(JSON.stringify(value)));
const decode=value=>JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(value.replace(/-/g,'+').replace(/_/g,'/').padEnd(Math.ceil(value.length/4)*4,'=')),c=>c.charCodeAt(0))));
export const appleRevocationConfigured=env=>env?.APPLE_CLIENT_ID==='app.hatri.mobile'&&/^[A-Z0-9]{10}$/.test(env.APPLE_TEAM_ID||'')&&/^[A-Z0-9]{10}$/.test(env.APPLE_KEY_ID||'')&&typeof env.APPLE_PRIVATE_KEY==='string'&&env.APPLE_PRIVATE_KEY.includes('BEGIN PRIVATE KEY');
// Expose only fixed error codes, never Apple's response body, tokens or keys.
export const APPLE_REVOCATION_ERRORS=Object.freeze(['apple_client_configuration','apple_code_invalid','apple_identity_mismatch','revocation_unavailable']);
async function providerError(response){
 let code;
 try{code=(await response.json())?.error;}catch{}
 if(code==='invalid_client'||code==='unauthorized_client')return Error('apple_client_configuration');
 if(code==='invalid_grant')return Error('apple_code_invalid');
 return Error('revocation_unavailable');
}
async function clientSecret(env,now){
 const raw=env.APPLE_PRIVATE_KEY.replace(/-----BEGIN PRIVATE KEY-----|-----END PRIVATE KEY-----|\s/g,'');
 const key=await crypto.subtle.importKey('pkcs8',Uint8Array.from(atob(raw),c=>c.charCodeAt(0)),{name:'ECDSA',namedCurve:'P-256'},false,['sign']);
 const data=part({alg:'ES256',kid:env.APPLE_KEY_ID})+'.'+part({iss:env.APPLE_TEAM_ID,iat:now,exp:now+300,aud:'https://appleid.apple.com',sub:env.APPLE_CLIENT_ID});
 return data+'.'+b64(new Uint8Array(await crypto.subtle.sign({name:'ECDSA',hash:'SHA-256'},key,encoder.encode(data))));
}
export async function revokeNativeAppleCode(env,code,appleSubject,{fetcher=fetch,now=Math.floor(Date.now()/1000)}={}){
 if(!appleRevocationConfigured(env)||typeof code!=='string'||code.length<1||code.length>2048||typeof appleSubject!=='string'||!appleSubject)throw Error('revocation_unavailable');
 const secret=await clientSecret(env,now);
 // Workers supports manual and follow only. Never forward credentials
 // to a redirect target or treat a redirect as provider confirmation.
 const post=async(path,parameters)=>{
  const response=await fetcher('https://appleid.apple.com/auth/'+path,{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams({client_id:env.APPLE_CLIENT_ID,client_secret:secret,...parameters}),redirect:'manual',signal:AbortSignal.timeout(10000)});
  if(response.status>=300&&response.status<400)throw Error('revocation_unavailable');
  return response;
 };
 const exchange=await post('token',{grant_type:'authorization_code',code});
 if(!exchange.ok)throw await providerError(exchange);
 const result=await exchange.json();
 // This ID token is obtained directly over authenticated TLS from Apple's
 // token service. It is not a token supplied by the caller.
 const claims=decode(result.id_token.split('.')[1]);
 if(claims.iss!=='https://appleid.apple.com'||claims.aud!==env.APPLE_CLIENT_ID||claims.sub!==appleSubject||!Number.isSafeInteger(claims.exp)||claims.exp<=now)throw Error('apple_identity_mismatch');
 const token=result.refresh_token||result.access_token;
 if(typeof token!=='string'||!token)throw Error('revocation_unavailable');
 const response=await post('revoke',{token,token_type_hint:result.refresh_token?'refresh_token':'access_token'});
 if(!response.ok)throw await providerError(response);
 return true;
}
