/* Cloud lyric cache. Exact track identity, short retry backoff, shared in-flight requests. */
(()=>{
'use strict';
const api=window.SMRemote,core=window.SMCore;if(!api||!core)return;
const cache=new Map(),jobs=new Map(),retry=new Map(),MAX=48,TTL=45*60*1000,WEAK_TTL=90000;
let warming=false,queueRequestAt=0,queueFor='',queueRows=[];
const canonical=t=>{const v=core.variants(t)[0]||t;return {...t,title:core.stripCredits(v.title),artist:core.canonicalArtist(v.artist)==='m i a'?'M.I.A.':v.artist};};
const searchRequests=t=>{
 const main=canonical(t);
 const alt=core.catalogTitle?.(main.title,main.artist);
 // Older installed bridges do not know catalog aliases. Query the actual
 // catalog title separately so the cloud patch works without reinstalling.
 return alt?[{...main,title:'ЧП',artist:'Баста feat. Гуф'},{...main,title:'ChP',artist:'Баста feat. GUF'},main]:[main];
};
const identity=t=>{const v=canonical(t);return core.canonicalArtist(v.artist)+'|'+core.baseTitle(v.title)+'|'+core.version(v.title);};
const id=t=>String(t.url||'').split(/[?#]/)[0]||identity(t);
const duration=t=>Number(t.duration)||0;
const usable=(entry,t)=>entry&&Date.now()-entry.at<TTL&&(!entry.duration||!duration(t)||Math.abs(entry.duration-duration(t))<=5);
function find(t){const direct=cache.get(id(t));if(usable(direct,t))return direct;return [...cache.values()].reverse().find(e=>e.identity===identity(t)&&usable(e,t));}
function validate(r,t,e){
 if(!r||(!r.ttml&&!core.looksLikeLyrics(r)))return null;
 const d=duration(t),rd=Number(r.duration)||0;
 // An identical URL alone is not proof of timing if the provider reports a different duration.
 const verified=d>0&&((rd>0&&Math.abs(d-rd)<=5)||(!rd&&e.duration>0&&Math.abs(e.duration-d)<=5&&!r.durationMismatch));
 if(verified)return r;
 if(r.ttml&&!r.plainLyrics&&!r.timedLines?.length&&!r.syncedLyrics)return {...r,needsTimingCheck:true};
 const text=r.plainLyrics||r.timedLines?.map(l=>l.text).join('\n')||core.parseLRC(r.syncedLyrics).map(l=>l.text).join('\n');
 return text?{...r,plainLyrics:text,syncedLyrics:null,timedLines:null,ttml:null,durationMismatch:!!(d&&rd&&Math.abs(d-rd)>12)}:null;
}
function candidates(t){const e=find(t);return e?(e.data||[]).map(r=>validate(r,t,e)).filter(Boolean):[];}
function save(t,data){
 if(!Array.isArray(data)||!data.length)return;
 const e={id:id(t),identity:identity(t),duration:duration(t),data,at:Date.now()};
 cache.delete(e.id);cache.set(e.id,e);while(cache.size>MAX)cache.delete(cache.keys().next().value);
 try{const items=[...cache.values()].slice(-12);localStorage.setItem('sm-lyrics-cache-v3',JSON.stringify(items));}catch{}
}
try{for(const e of JSON.parse(localStorage.getItem('sm-lyrics-cache-v3')||'[]'))if(e?.id&&Array.isArray(e.data)&&Date.now()-e.at<TTL)cache.set(e.id,e);}catch{}
async function get(t,{force=false,warm=false}={}){
 const k=id(t),d=duration(t),hit=find(t);
 if(!force&&hit&&(!d||hit.duration&&Math.abs(hit.duration-d)<=5||hit.data.some(r=>Number(r.duration)>0&&Math.abs(r.duration-d)<=5))){const data=candidates(t);const best=core.choose(data,t);if(best&&(core.timingQuality(best,t)>=3||Date.now()-hit.at<WEAK_TTL))return {ok:true,data,cached:true};}
 const j=k+'|'+Math.round(d);if(jobs.has(j))return jobs.get(j);
 if(warm&&retry.get(k)>Date.now())return {ok:false,data:[]};
 const job=(async()=>{try{const settled=await Promise.allSettled(searchRequests(t).map(track=>api.runtime.sendMessage({type:'lyrics',track})));const good=settled.flatMap(x=>x.status==='fulfilled'&&x.value?.ok?[x.value]:[]);const result=good.length?{ok:true,data:[...new Map(good.flatMap(x=>x.data||[]).map(x=>[x.source+'|'+x.id+'|'+x.trackName+'|'+x.artistName,x])).values()]}:{ok:false,error:'Источники недоступны'};if(result?.ok&&result.data?.length){save(t,result.data);if(core.choose(candidates(t),t))retry.delete(k);else retry.set(k,Date.now()+60000);}else retry.set(k,Date.now()+20000);return result||{ok:false};}catch(e){retry.set(k,Date.now()+20000);return {ok:false,error:String(e)};}finally{jobs.delete(j);}})();
 jobs.set(j,job);return job;
}
window.SMLyricsCache={get,candidates};
async function prefetch(){
 if(warming||document.hidden||!api.state.title)return;
 const s=api.state,current=id(s);
 if(queueFor!==current){queueFor=current;queueRows=[];queueRequestAt=0;}
 let q=s.queue||[];
 // Only Bridge 0.18 restores native queue state. Do not silently open the queue on older bridges.
 const stage=document.getElementById('soundmod-root')?.shadowRoot?.getElementById('stage');
 if(!q.length&&!queueRows.length&&s.controls?.queue&&s.bridgeVersion>=18&&stage&&!stage.hidden&&Date.now()-queueRequestAt>20000){
  queueRequestAt=Date.now();warming=true;
  try{const response=await api.command('queue-snapshot',{silent:true});if(id(api.state)===current&&response?.ok&&Array.isArray(response.data))queueRows=response.data;}
  finally{warming=false;}
 }
 if(id(api.state)!==current)return;
 if(!q.length)q=queueRows;
 const p=s.pool||[],i=q.findIndex(t=>id(t)===current);
 const source=q.length?(i>=0?q.slice(i+1):q):p;
 const rows=[...new Map(source.filter(t=>t?.title&&(t.artist||core.variants(t)[0]?.artist)&&id(t)!==id(s)).map(t=>[id(t),t])).values()].slice(0,10);
 const todo=rows.filter(t=>{if(retry.get(id(t))>Date.now())return false;const hit=find(t);return !hit||(core.timingQuality(core.choose(candidates(t),t),t)<3&&Date.now()-hit.at>WEAK_TTL);});
 if(!todo.length)return;
 warming=true;try{for(let i=0;i<todo.length;i+=2){if(document.hidden)break;await Promise.allSettled(todo.slice(i,i+2).map(t=>get(t,{warm:true})));}}finally{warming=false;}
}
setTimeout(prefetch,1200);setInterval(prefetch,5000);document.addEventListener('visibilitychange',()=>{if(!document.hidden)prefetch();});window.addEventListener('focus',prefetch);
})();
