// Runs in the top-level SoundCloud tab. Cloud UI has no extension privileges.
(()=>{
 'use strict';
 if(window.top!==window||!['https://soundcloud.com','https://www.soundcloud.com'].includes(location.origin))return;
 const origin='https://localcatorno.github.io',channel='soundmod-pages-v1';
 function alive(){try{return !!(chrome?.runtime?.id&&chrome?.storage?.local);}catch{return false;}}
 if(!alive())return;
 const allowed=new Set(['state','command','service','store-get','store-set','store-remove']);
 const frame=document.createElement('iframe');frame.id='soundmod-cloud-frame';frame.title='SoundMod';
 frame.setAttribute('sandbox','allow-scripts allow-same-origin allow-popups allow-downloads');
 frame.referrerPolicy='origin';frame.style.cssText='position:fixed!important;inset:auto 0 0 0!important;width:100%!important;height:145px!important;border:0!important;background:transparent!important;z-index:2147483645!important;visibility:hidden!important;pointer-events:none!important;';
 const url=new URL('/SoundMod/embed.html',origin);url.searchParams.set('parent',location.origin);url.searchParams.set('cb',String(Date.now()));
 let disabled=false,lastSeen=0,mode='off',lastTitle='',requests=0,disposed=false;
 function detach(){if(disposed)return;disposed=true;paint('off');frame.remove();}
 function paint(next){
  if(disposed||disabled||!lastTitle)next='off';
  const host=document.getElementById('soundmod-root');
  if(!host?.shadowRoot)next='off';
  if(host){
   if(!host.shadowRoot?.getElementById('sm-cloud-local-style')){const style=document.createElement('style');style.id='sm-cloud-local-style';style.textContent=':host([data-sm-cloud="mini"]) .dock{pointer-events:none!important}:host([data-sm-cloud="mini"]) .dock>*{visibility:hidden!important}:host([data-sm-cloud="full"]) .app{visibility:hidden!important;pointer-events:none!important}';host.shadowRoot?.append(style);}
   if(next==='off')delete host.dataset.smCloud;else host.dataset.smCloud=next;
  }
  mode=next;
  frame.style.setProperty('visibility',mode==='off'?'hidden':'visible','important');frame.style.setProperty('pointer-events',mode==='off'?'none':'auto','important');
  frame.style.setProperty('height',mode==='full'?'100%':'145px','important');
  document.documentElement.classList.toggle('sm-cloud-open',mode==='full');
 }
 const post=(type,data)=>frame.contentWindow?.postMessage({channel,type,...data},origin);
 window.addEventListener('message',async e=>{
  if(disposed||!alive()){detach();return;}if(e.source!==frame.contentWindow||e.origin!==origin||e.data?.channel!==channel)return;
  const m=e.data;
  if(m.type==='layout'&&['mini','full','off'].includes(m.mode)){lastSeen=Date.now();paint(m.mode);return;}
  if(m.type!=='request'||typeof m.id!=='string'||m.id.length>120||!allowed.has(m.op)||requests>=16)return;
  requests++;try{
   const response=await chrome.runtime.sendMessage({type:'sm-embed-rpc',op:m.op,name:m.name,value:m.value});
   if(m.op==='state'&&response?.ok){lastTitle=response.data?.title||'';lastSeen=Date.now();if(!lastTitle)paint('off');}
   post('response',{id:m.id,response});
  }catch(err){if(!alive()){detach();return;}post('response',{id:m.id,response:{ok:false,error:String(err.message||err)}});}finally{requests--;}
 });
 const keys=k=>['adBlock','offset','reduceMotion','waveHistory','disabled'].includes(k)||k.startsWith('lyrics:');
 chrome.storage.onChanged.addListener((changes,area)=>{if(area!=='local')return;if(changes.disabled){disabled=!!changes.disabled.newValue;if(disabled)paint('off');}const safe=Object.fromEntries(Object.entries(changes).filter(([k])=>keys(k)));if(Object.keys(safe).length)post('storage',{changes:safe});});
 chrome.runtime.onMessage.addListener(m=>{if(['sm-capture-state','sm-transcript','sm-lab-frame'].includes(m?.type))post('event',{value:m});});
 chrome.storage.local.get({disabled:false}).then(s=>{if(!alive()){detach();return;}disabled=s.disabled;frame.src=url.href;document.documentElement.append(frame);}).catch(()=>detach());
 const timer=setInterval(()=>{if(disposed||!alive()){detach();clearInterval(timer);return;}if(mode!=='off'&&Date.now()-lastSeen>12000)paint('off');},1000);
 window.addEventListener('pagehide',()=>paint('off'));
})();
