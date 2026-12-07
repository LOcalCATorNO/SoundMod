// Isolated content script on this one Pages project. Data-only messages, no remote script execution.
(()=>{
 const channel='soundmod-pages-v1';
 const allowed=new Set(['state','command','service','store-get','store-set','store-remove']);
 const origin='https://localcatorno.github.io';
 if(location.origin!==origin||!location.pathname.startsWith('/SoundMod/'))return;
 const post=(type,data)=>window.postMessage({channel,type,...data},origin);
 window.addEventListener('message',async e=>{
  if(e.source!==window||e.origin!==origin||e.data?.channel!==channel||e.data?.type!=='request'||typeof e.data.id!=='string'||!allowed.has(e.data.op))return;
  const {id,op,name,value}=e.data;
  try{const response=await chrome.runtime.sendMessage({type:'sm-pages-rpc',op,name,value});post('response',{id,response});}
  catch(err){post('response',{id,response:{ok:false,error:String(err.message||err)}});}
 });
 chrome.storage.onChanged.addListener((changes,area)=>{if(area!=='local')return;const safe=Object.fromEntries(Object.entries(changes).filter(([k])=>['adBlock','offset','reduceMotion','waveHistory','disabled'].includes(k)||k.startsWith('lyrics:')));if(Object.keys(safe).length)post('storage',{changes:safe});});
 chrome.runtime.onMessage.addListener(m=>{if(['sm-capture-state','sm-transcript','sm-lab-frame'].includes(m?.type))post('event',{value:m});});
 post('ready',{});
})();
