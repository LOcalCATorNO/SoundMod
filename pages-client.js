// Runs as ordinary website JavaScript. Extension exposes only the narrow data protocol.
(()=>{
 const channel='soundmod-pages-v1',pending=new Map(),storageEvents=new Set(),runtimeEvents=new Set();
 const embedded=location.pathname.endsWith('/embed.html')&&window.parent!==window;
 const parentOrigin=new URLSearchParams(location.search).get('parent');
 if(embedded&&!['https://soundcloud.com','https://www.soundcloud.com'].includes(parentOrigin))return;
 const peer=embedded?window.parent:window,peerOrigin=embedded?parentOrigin:location.origin;
 const post=(message)=>peer.postMessage({channel,...message},peerOrigin);
 let counter=0,busy=false,seen=false,lastOk=0,emptyCount=0,lastLayout='';
 const empty={title:'',artist:'',url:'',art:'',time:0,duration:0,playing:false,volume:1,controls:{},pool:[]};
 const rpc=(op,value,name,timeout=4000)=>new Promise((resolve,reject)=>{
  const id=Date.now().toString(36)+'-'+(++counter);const timer=setTimeout(()=>{pending.delete(id);reject(Error('Bridge не отвечает'));},timeout);pending.set(id,{resolve,reject,timer});post({type:'request',id,op,value,name});
 });
 const data=async(...args)=>{const r=await rpc(...args);if(!r?.ok)throw Error(r?.error||'Bridge unavailable');return r.data;};
 function report(ok,message){const notice=document.getElementById('connection');if(notice){notice.hidden=ok;document.getElementById('connection-text').textContent=message||'Открой SoundCloud и включи трек.';}}
 const bridge={embedded,state:{...empty},runtime:{sendMessage:async m=>{if(m.type==='sm-clock')return {ok:true};try{return await data('service',m,undefined,45000);}catch(e){return {ok:false,error:e.message};}},onMessage:{addListener:fn=>runtimeEvents.add(fn)}},storage:{local:{get:async k=>{try{return await data('store-get',k);}catch{return typeof k==='object'&&!Array.isArray(k)?k:{};}},set:async v=>{try{await data('store-set',v);}catch{}},remove:async k=>{try{await data('store-remove',k);}catch{}}},onChanged:{addListener:fn=>storageEvents.add(fn)}},command:async(n,v)=>{try{const result=await data('command',v,n,15000);poll();return {ok:true,data:result};}catch(e){report(false,e.message);return {ok:false,error:e.message};}}};
 window.SMRemote=bridge;
 window.addEventListener('message',e=>{if(e.source!==peer||e.origin!==peerOrigin||e.data?.channel!==channel)return;const m=e.data;if(m.type==='response'){const p=pending.get(m.id);if(!p)return;clearTimeout(p.timer);pending.delete(m.id);p.resolve(m.response);seen=true;}else if(m.type==='ready'){seen=true;poll();}else if(m.type==='storage')storageEvents.forEach(f=>f(m.changes,'local'));else if(m.type==='event')runtimeEvents.forEach(f=>f(m.value));});
 async function poll(){if(busy)return;busy=true;try{const s=await data('state',null,undefined,2200);if(!s?.title&&bridge.state.title&&++emptyCount<3)return;emptyCount=0;bridge.state={...empty,...s,receivedAt:performance.now()};lastOk=Date.now();layout();report(!!s.title,'Включи трек в открытой вкладке SoundCloud.');}catch(e){/* retain last successful track and lyrics during a transient bridge timeout */report(false,seen?e.message:'Установи SoundMod Bridge и обнови страницу.');}finally{busy=false;}}
 function layout(){if(!embedded)return;const root=document.getElementById('soundmod-root')?.shadowRoot;const full=['stage','picker','sync-editor','sleep-menu'].some(id=>{const el=root?.getElementById(id);return el&&!el.hidden;});const app=root?.querySelector('.app');const mode=!bridge.state.title||!app||app.classList.contains('inactive')?'off':full?'full':'mini';if(mode!==lastLayout||Date.now()-lastOk<700){lastLayout=mode;post({type:'layout',mode});}}
 if(embedded){const watch=()=>{const root=document.getElementById('soundmod-root')?.shadowRoot;if(!root){setTimeout(watch,100);return;}new MutationObserver(layout).observe(root,{subtree:true,attributes:true,attributeFilter:['hidden','class']});layout();};document.addEventListener('DOMContentLoaded',watch,{once:true});}
 setInterval(poll,650);document.addEventListener('visibilitychange',poll);window.addEventListener('focus',poll);window.addEventListener('pageshow',poll);document.addEventListener('DOMContentLoaded',poll);poll();
})();
