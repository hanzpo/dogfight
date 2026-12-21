import assert from 'node:assert/strict';
const base='http://127.0.0.1:8788';
let cookie;
async function call(path,method='GET',body,expected=200){
 const res=await fetch(base+path,{method,headers:{origin:base,...(cookie?{cookie}:{}),...(body?{'content-type':'application/json'}:{})},body:body?JSON.stringify(body):undefined});
 const data=await res.json();
 if (res.headers.has("set-cookie")) cookie=res.headers.get("set-cookie").split(';')[0];
 assert.equal(res.status,expected,JSON.stringify(data).slice(0,110));return data;
}
const old=(await call('/api/matches')).matches[0];
const replay=await call('/api/matches/'+old.id+'/replay');
const {summary}=await call('/api/matches/'+old.id);
assert(summary.durationS>0);
const account=await call('/api/auth/guest','POST');
assert(account.account.anonymous);
const match=await call('/api/live/start','POST',{opponent:'basic'});
assert(match.ranked);
await new Promise(r=>setTimeout(r,summary.durationS*1000/32+300));
const path='/api/live/'+match.matchId+'/result';
const result={humanAircraftId:'blue-1',summary,replay:JSON.stringify(replay)};
assert((await call(path,'POST',result)).counted);
await call(path,'POST',result,409);
assert.deepEqual(await call('/api/matches/'+match.matchId+'/replay'),replay);
assert.equal((await call('/api/me/matches')).matches.length,1);
assert((await call('/api/leaderboard')).leaderboard.length>0);
await call('/api/signout','POST');
assert.equal((await call('/api/me')).account,null);
console.log('Cloudflare results, atomic settlement, persisted replay, guest and logout passed');
