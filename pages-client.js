// Runs as ordinary website JavaScript. Extension exposes only the narrow data protocol.
(()=>{
 const channel='soundmod-pages-v1',pending=new Map(),storageEvents=new Set(),runtimeEvents=new Set();
 let counter=0,busy=false,seen=false,lastOk=0;
 const empty={title:'',artist:'',url:'',art:'',time:0,duration:0,playing:false,volume:1,controls:{},pool:[]};
 const rpc=(op,value,name,timeout=4000)=>new Promise((resolve,reject)=>{
  const id=Date.now().toString(36)+'-'+(++counter);const timer=setTimeout(()=>{pending.delete(id);reject(Error('Bridge не отвечает'));},timeout);pending.set(id,{resolve,reject,timer});window.postMessage({channel,type:'request',id,op,value,name},location.origin);
 });
 const data=async(...args)=>{const r=await rpc(...args);if(!r?.ok)throw Error(r?.error||'Bridge unavailable');return r.data;};
 function report(ok,message){const notice=document.getElementById('connection');if(notice){notice.hidden=ok;document.getElementById('connection-text').textContent=message||'Открой SoundCloud и включи трек.';}}
 const bridge={state:{...empty},runtime:{sendMessage:async m=>{if(m.type==='sm-clock')return {ok:true};try{return await data('service',m,undefined,45000);}catch(e){return {ok:false,error:e.message};}},onMessage:{addListener:fn=>runtimeEvents.add(fn)}},storage:{local:{get:async k=>{try{return await data('store-get',k);}catch{return typeof k==='object'&&!Array.isArray(k)?k:{};}},set:async v=>{try{await data('store-set',v);}catch{}},remove:async k=>{try{await data('store-remove',k);}catch{}}},onChanged:{addListener:fn=>storageEvents.add(fn)}},command:async(n,v)=>{try{await data('command',v,n,15000);poll();}catch(e){report(false,e.message);}}};
 window.SMRemote=bridge;
 window.addEventListener('message',e=>{if(e.source!==window||e.origin!==location.origin||e.data?.channel!==channel)return;const m=e.data;if(m.type==='response'){const p=pending.get(m.id);if(!p)return;clearTimeout(p.timer);pending.delete(m.id);p.resolve(m.response);seen=true;}else if(m.type==='ready'){seen=true;poll();}else if(m.type==='storage')storageEvents.forEach(f=>f(m.changes,'local'));else if(m.type==='event')runtimeEvents.forEach(f=>f(m.value));});
 async function poll(){if(busy||document.hidden)return;busy=true;try{const s=await data('state',null,undefined,2200);bridge.state={...empty,...s};lastOk=Date.now();report(!!s.title,'Включи трек в открытой вкладке SoundCloud.');}catch(e){if(Date.now()-lastOk>3500)bridge.state={...empty};report(false,seen?e.message:'Установи SoundMod Bridge и обнови страницу.');}finally{busy=false;}}
 setInterval(poll,650);document.addEventListener('visibilitychange',poll);document.addEventListener('DOMContentLoaded',poll);poll();
})();
