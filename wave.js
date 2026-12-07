/* Local preference ranking; no account tokens, no remote profiling. */
(function(g){'use strict';
 const norm=s=>String(s||'').toLowerCase().normalize('NFKC').replace(/[^\p{L}\p{N}]+/gu,' ').trim();
 const id=t=>t.url||norm(t.artist+' '+t.title);
 function rank(pool,history,current,mode='mix',now=Date.now()){
  const h=Object.values(history||{}), affinity=new Map();
  for(const x of h){const a=norm(x.artist);if(!a)continue;const age=Math.max(0,now-(x.updated||now))/86400000;const weight=Math.exp(-age/28)*(3*(x.liked?1:0)+2*(x.completed||0)-2*(x.skips||0)+Math.min(3,(x.seconds||0)/120));affinity.set(a,(affinity.get(a)||0)+weight);}
  const uniq=new Map();for(const t of pool||[]){if(t.title&&t.url&&!uniq.has(id(t)))uniq.set(id(t),t);}
  return [...uniq.values()].filter(t=>id(t)!==id(current||{})&&!history?.[id(t)]?.excluded).map(t=>{const x=history?.[id(t)]||{},a=affinity.get(norm(t.artist))||0,known=!!x.seconds||!!x.liked;const recent=x.updated&&now-x.updated<600000;const score=Math.max(-8,Math.min(12,a))*.65+(t.liked||x.liked?4:0)+(!known?mode==='new'?8:2:mode==='favorites'?6:-1)-(recent?9:0)-(x.skips||0)*2+(norm(t.artist)===norm(current?.artist)?1:0);return {...t,score};}).filter(t=>mode!=='new'||!history?.[id(t)]?.seconds).sort((a,b)=>b.score-a.score||a.title.localeCompare(b.title)).slice(0,40);
 }
 function observe(history,t,event,now=Date.now()){if(!t?.title||!t.url)return history;const k=id(t),x=history[k]||{title:t.title,artist:t.artist,url:t.url,seconds:0,skips:0,completed:0};if(event.type==='listen')x.seconds+=Math.max(0,Math.min(5,event.seconds||0));if(event.type==='skip')x.skips++;if(event.type==='complete')x.completed++;if(event.type==='like')x.liked=!!event.value;if(event.type==='exclude')x.excluded=!!event.value;x.updated=now;history[k]=x;return Object.fromEntries(Object.entries(history).sort((a,b)=>b[1].updated-a[1].updated).slice(0,600));}
 g.SMWave={rank,observe,id};if(typeof module!=='undefined')module.exports=g.SMWave;
})(globalThis);
