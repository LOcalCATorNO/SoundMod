/* Pure metadata and timing helpers, shared by the preview and extension. */
(function(root){
  const clean = s => String(s||'').trim();
  const norm = s => clean(s).normalize('NFKC').toLowerCase().replace(/ё/g,'е').replace(/[^\p{L}\p{N}]+/gu,' ').trim();
  function clock(s){const p=clean(s).split(':').map(Number);return p.every(Number.isFinite)?p.reduce((a,b)=>a*60+b,0):0;}
  function fmt(n){n=Math.max(0,Math.floor(n||0));return Math.floor(n/60)+':'+String(n%60).padStart(2,'0');}
  function parseLRC(s){
    const offset=Number(String(s||'').match(/\[offset:([+-]?\d+)\]/i)?.[1]||0)/1000;
    const stamp=m=>+m[1]*60 + +m[2]+Number('0.'+(m[3]||'0'));
    return String(s||'').split(/\r?\n/).flatMap(line=>{
      const stamps=[...line.matchAll(/\[(\d+):(\d{1,2})(?:[.:](\d{1,3}))?\]/g)];
      const body=line.replace(/\[\d+:\d{1,2}(?:[.:]\d{1,3})?\]/g,'').trim();
      const marks=[...body.matchAll(/<(\d+):(\d{1,2})(?:[.:](\d{1,3}))?>/g)];
      const text=body.replace(/<\d+:\d{1,2}(?:[.:]\d{1,3})?>/g,'').trim();
      return stamps.map(m=>{const time=Math.max(0,stamp(m)+offset),delta=stamp(m)-stamp(stamps[0]);
        const words=marks.map((w,i)=>({text:body.slice(w.index+w[0].length,marks[i+1]?.index??body.length),start:Math.max(time,stamp(w)+delta+offset),end:marks[i+1]?Math.max(time,stamp(marks[i+1])+delta+offset):null})).filter(w=>w.text.trim());
        return {time,text, ...(words.length&&body.slice(0,marks[0].index).trim()===''?{words}:{})};});
    }).sort((a,b)=>a.time-b.time).map((l,i,a)=>({...l,...(l.words?{words:l.words.map(w=>({...w,end:Math.max(w.start+.04,w.end??a[i+1]?.time??w.start+1)}))}:{})}));
  }
  function progress(word,time){return Math.max(0,Math.min(1,(time-word.start)/Math.max(.04,word.end-word.start)));}
  function lrcTime(t){let n=Math.max(0,Math.round(t*100));return String(Math.floor(n/6000)).padStart(2,'0')+':'+String(Math.floor(n/100)%60).padStart(2,'0')+'.'+String(n%100).padStart(2,'0');}
  function serializeLRC(lines){return lines.map(l=>'['+lrcTime(l.time)+']'+(l.words?.length?l.words.map(w=>'<'+lrcTime(w.start)+'>'+w.text).join('')+'<'+lrcTime(l.words.at(-1).end)+'>':l.text)).join('\n');}
  function activeLine(lines,time){let lo=0,hi=lines.length;while(lo<hi){let mid=(lo+hi)>>1;if(lines[mid].time<=time)lo=mid+1;else hi=mid;}return lo-1;}
  function similarity(a,b){a=norm(a);b=norm(b);if(!a||!b)return 0;if(a===b)return 1;const x=new Set(a.split(' ')),y=new Set(b.split(' '));return [...x].filter(v=>y.has(v)).length/new Set([...x,...y]).size;}
  // Strip credits, not version labels. Mixed-language aliases are common in Russian catalogs.
  const stripCredits=s=>clean(s).replace(/\s*[\[(](?:feat\.?|ft\.?|featuring|with|при участии)\s+[^\])]*[\])]/gi,'').replace(/\s+(?:feat\.?|ft\.?|featuring|при участии)\s+.*$/i,'').trim();
  const stripTranslation=s=>/[а-яё]/i.test(s)?clean(s).replace(/\s*\(([a-z][a-z '\-]{2,60})\)\s*$/i,(m,v)=>/^(?:remix|cover|live|acoustic|instrumental|remaster(?:ed)?|sped up|slowed|nightcore|version|part)\b/i.test(v)?m:'').trim():clean(s);
  const aliases=[['M.I.A.','M I A','MIA'],['Децл','Detsl','Decl','Detsl aka Le Truk','Децл aka Le Truk','Децл (Detsl aka Le Truk)','ДеЦл aka Le Трук','Le Truk'],['Баста','Basta'],['Гуф','Guf'],['Купер','Kuper'],['ШЕFF','SHEFF','Мастер Шеff'],['Секси Лия','Sexy Lia','Sexy Liya']];
  function canonicalArtist(s){let n=norm(s);for(const group of aliases){for(const alias of [...group].sort((a,b)=>b.length-a.length)){const token=norm(alias);n=(' '+n+' ').split(' '+token+' ').join(' '+norm(group[0])+' ').trim();}}return n;}
  function artistAliases(s){const n=canonicalArtist(s);const group=aliases.find(g=>norm(g[0])===n);return group?[clean(s),...group.slice(0,4)]:[clean(s)];}
  // Catalog aliases are scoped to the credited artists and exact original title.
  // Never apply them to the 2.0 sequel or unrelated tracks named "ЧП".
  function catalogTitle(title,artist){
    const n=norm(stripCredits(title)),a=canonicalArtist(artist).split(' ');
    const pair=a.includes('баста')&&a.includes('гуф');
    const original=['чайный пьяница','чп','chp','ch p','ч п','чп чайный пьяница','chp chaynyy pyanitsa','чайный пьяница чп','чп td'];
    return pair&&original.includes(n)?'ЧП':null;
  }
  function variants(t){
    const title=clean(t.title).replace(/^current track:\s*/i,'').replace(/\s*[\[(](?:official(?: music)? video|lyrics?|audio|официальное видео|текст песни)[^\])]*[\])]/gi,'').trim();
    const artist=clean(t.artist), split=title.match(/^(.{1,100}?)\s*[-–—]\s+(.+)$/)||title.match(/^(.{1,100}?)\s+[-–—]\s*(.+)$/);
    const main=split?{artist:split[1].trim(),title:split[2].trim()}:{artist,title};
    const short=stripCredits(main.title);const alt=catalogTitle(short,main.artist);const catalog=alt?[{artist:'Баста feat. Гуф',title:'ЧП'},{artist:'Баста feat. GUF',title:'ChP'},{artist:'Guf feat. Баста',title:'ЧП'},{artist:'Basta & Guf',title:'ChP'}]:[];const rows=[main,...catalog,{artist:main.artist,title:short},...artistAliases(main.artist).map(artist=>({artist,title:short})),{artist:'',title:short}];
    if(split&&canonicalArtist(artist)===canonicalArtist(main.artist))rows.push({artist,title:main.title});
    const alternate=rows.flatMap(r=>{const title=stripTranslation(r.title.replace(/\s*[\[(](?:re-?master(?:ed)?|ремастер)(?:[^\])]*?)[\])]/gi,'').trim());return title!==r.title?[{...r,title}]:[];});return [...new Map([...rows,...alternate].filter(r=>r.title).map(r=>[norm(r.artist)+'|'+norm(r.title),r])).values()];
  }
  function searchVariants(t){const v=variants(t),x=v[0];if(!x)return [];const title=stripCredits(x.title);const alt=catalogTitle(title,x.artist);const preferred=alt?v.slice(1,5):[];return [...new Map([...preferred,{artist:x.artist,title},...artistAliases(x.artist).map(artist=>({artist,title})),{artist:'',title},...v].map(r=>[norm(r.artist)+'|'+norm(r.title),r])).values()];}
  // Exact title AND artist for automatic selection. Keep versions intact.
  const artistNorm = s => canonicalArtist(s).split(' ').filter(x=>!['и','and','feat','ft','featuring','with'].includes(x)).sort().join(' ');
  function exactMatch(r,t){const x=variants(t)[0];if(!x||!x.artist||!r.artistName||!r.trackName)return false;return (baseTitle(r.trackName)===baseTitle(x.title)||!!(catalogTitle(r.trackName,r.artistName)&&catalogTitle(x.title,x.artist)))&&version(r.trackName)===version(x.title)&&artistQuality(r.artistName,x.artist)>=.92&&(!Number(r.duration)||!Number(t.duration)||Math.abs(Number(r.duration)-Number(t.duration))<=12);}
  function autoPick(records,t){return records.find(r=>exactMatch(r,t)&&!r.durationMismatch&&!r.unverifiedMetadata);}
  function rank(records,t){return records.map(r=>{
    const v=variants(t);let best=0;
    for(const x of v){const ts=similarity(baseTitle(r.trackName),baseTitle(x.title)),as=artistQuality(r.artistName,x.artist); if(ts<.6)continue;
      const score=ts*5+as*3+(r.syncedLyrics?0.6:0)+(x.artist?0:-.7); best=Math.max(best,score);}
    return {record:r,score:best,exact:exactMatch(r,t)};}).sort((a,b)=>Number(b.exact)-Number(a.exact)||b.score-a.score);}
  // Keep version suffixes meaningful; remaster is not a different composition.
  const baseTitle=s=>norm(stripTranslation(stripCredits(clean(s))).replace(/\s*[\[(](?:re-?master(?:ed)?|ремастер)(?:[^\])]*?)[\])]/gi,''));
  const version=s=>{const n=norm(s);return (n.match(/(?:^| )(?:\d+ \d+|remix|cover|live|sped up|slowed|nightcore|ремикс|кавер|лайв|instrumental|инструментал|acoustic|акустика|(?:part|pt|часть|версия|version) \d+)(?= |$)/g)||[]).map(x=>x.trim()).concat((n.match(/(?:^| )(\d+|ii|iii|iv|v)$/)&&!/(?:\d+ \d+)$/.test(n))?[n.match(/(?:^| )(\d+|ii|iii|iv|v)$/)[1]]:[]).join('|');};
  function spacedWords(words,lineText){
    if(!Array.isArray(words)||!words.length)return [];
    const reference=String(lineText||'').trim();
    let pos=0,ok=!!reference,parts=[];
    for(const word of words){
      const token=String(word.text||'').trim();
      if(!token){parts.push({...word,text:String(word.text||'')});continue;}
      const next=reference.toLowerCase().indexOf(token.toLowerCase(),pos);
      if(next<0||reference.slice(pos,next).trim()){ok=false;break;}
      parts.push({...word,text:reference.slice(pos,next+token.length)});pos=next+token.length;
    }
    const raw=words.map(w=>String(w.text||''));
    if(ok&&!reference.slice(pos).trim()&&(/\s/.test(reference)||raw.length===1))return parts;
    if(raw.some(w=>/\s/.test(w)))return words;
    return words.map((w,i)=>({...w,text:(i&&!/^[,.;:!?%)\]}…]/u.test(raw[i])&&!/['’\-]$/.test(raw[i-1])&&!/^['’]/.test(raw[i])?' ':'')+raw[i]}));
  }
  function lyricText(r){return (r?.timedLines?.length?r.timedLines.map(l=>l.words?.length?spacedWords(l.words,l.text).map(w=>w.text).join(''):l.text).join('\n'):'')||parseLRC(r?.syncedLyrics).map(l=>l.text).join('\n')||clean(r?.plainLyrics);}
  function looksLikeLyrics(r){const text=lyricText(r);if(!text||/^\s*(?:<(!doctype|html)|\{[\s"']|error:|access denied|not found|captcha|текст не найден)/i.test(text))return false;const tokens=text.match(/[\p{L}]+/gu)||[];if(!tokens.length)return false;const chars=tokens.reduce((n,w)=>n+w.length,0);if(tokens.some(w=>w.length>=40)&&tokens.filter(w=>w.length>=40).reduce((n,w)=>n+w.length,0)>chars*.25)return false;if(tokens.length>=8&&new Set(tokens.map(norm)).size<=2)return false;return true;}
  function textAgreement(a,b){const tokens=x=>norm(lyricText(x)).split(' ').filter(Boolean);const x=tokens(a),y=tokens(b);if(x.length<12||y.length<12)return 0;const grams=v=>new Set(v.slice(0,-2).map((w,i)=>v.slice(i,i+3).join(' ')));const u=grams(x),v=grams(y);return [...u].filter(z=>v.has(z)).length/Math.max(u.size,v.size,1);}
  function lineProgress(lines,i,time,duration){const l=lines[i];if(!l)return 0;const next=lines[i+1]?.time;const end=Number.isFinite(next)&&next>l.time?next:Math.min(duration>l.time?duration:Infinity,l.time+Math.max(1.5,Math.min(7,l.text.length*.105)));return progress({start:l.time,end:Math.max(l.time+.1,end)},time);}
  function editSim(a,b){a=baseTitle(a);b=baseTitle(b);if(!a||!b)return 0;let row=Array.from({length:b.length+1},(_,i)=>i);for(let i=1;i<=a.length;i++){let next=[i];for(let j=1;j<=b.length;j++)next[j]=Math.min(next[j-1]+1,row[j]+1,row[j-1]+(a[i-1]!==b[j-1]));row=next;}return 1-row[b.length]/Math.max(a.length,b.length);}
  function artistQuality(a,b){const x=new Set(artistNorm(a).split(' ').filter(Boolean)),y=new Set(artistNorm(b).split(' ').filter(Boolean));if(!x.size||!y.size)return 0;const same=[...y].filter(v=>x.has(v)).length;return Math.max(same/Math.max(x.size,y.size),same/y.size>=1&&y.size>=1? .92:0);}
  function matchQuality(r,t){if(!r?.trackName||!r.artistName||r.unverifiedMetadata)return 0;let best=0;for(const x of variants(t)){if(version(r.trackName)!==version(x.title))continue;const a=baseTitle(r.trackName),b=baseTitle(x.title);if(!a||!b)continue;const title=a===b?1:Math.max(similarity(a,b),editSim(a,b));const artist=artistQuality(r.artistName,x.artist);const delta=Number(r.duration)&&Number(t.duration)?Math.abs(r.duration-t.duration):Infinity;const sameDuration=delta<=5;const veryClose=delta<=2;if(title===1&&artist>=.75)best=Math.max(best,delta>12&&delta!==Infinity?.91:1);else if(title>=.88&&artist>=.75&&sameDuration&&a.length>=9)best=Math.max(best,.94);else if(title===1&&veryClose&&artist>0&&a.length>=9&&a.split(' ').length>=2)best=Math.max(best,.88);}
  return best;}
  function timingQuality(r,t){
    if(!r||r.durationMismatch)return 0;
    const d=Number(t?.duration),rd=Number(r.duration);
    if(d>0&&rd>0&&Math.abs(d-rd)>5)return 0;
    const rows=r.timedLines?.length?r.timedLines:parseLRC(r.syncedLyrics);
    if(!rows.length)return 0;
    if(d>0&&rows.at(-1).time>d+3)return 0;
    const good=rows.filter(l=>l.text&&Array.isArray(l.words)&&l.words.some(w=>Number.isFinite(w.start)&&Number.isFinite(w.end)&&w.end>w.start)).length;
    return good>=Math.max(1,Math.ceil(rows.filter(l=>l.text).length*.65))?3:2;
  }
  function choose(records,t){const valid=records.filter(looksLikeLyrics).map(r=>({r,q:matchQuality(r,t)})).filter(x=>x.q>=.88);const ambiguous=new Set(valid.filter(x=>x.q<.94&&valid.some(y=>y!==x&&y.q>=.88&&artistNorm(y.r.artistName)!==artistNorm(x.r.artistName))));for(const x of ambiguous)x.q=0;const quality=r=>timingQuality(r,t);let pool=valid.filter(x=>x.q>=.88);const credible=pool.filter(x=>x.q>=.94&&norm(lyricText(x.r)).split(' ').length>=20);const count=x=>new Set(credible.filter(y=>y!==x&&y.r.source!==x.r.source&&textAgreement(x.r,y.r)>=.65).map(y=>y.r.source)).size;const conflicting=credible.some(x=>credible.some(y=>y!==x&&y.r.source!==x.r.source&&textAgreement(x.r,y.r)<.15));if(conflicting){const max=Math.max(...credible.map(count));if(max===0)return undefined;pool=credible.filter(x=>count(x)===max);}const strong=pool.filter(x=>x.q>=.94);if(strong.length)pool=strong;return pool.sort((a,b)=>quality(b.r)-quality(a.r)||b.q-a.q)[0]?.r;}
  root.SMCore={catalogTitle,timingQuality,spacedWords,clean,norm,clock,fmt,parseLRC,activeLine,rank,variants,exactMatch,autoPick,progress,serializeLRC,matchQuality,choose,baseTitle,version,stripCredits,searchVariants,canonicalArtist,looksLikeLyrics,textAgreement,lineProgress};
})(typeof globalThis!=='undefined'?globalThis:window);
/* Match recognized short phrases against known lyrics, never invent a timestamp. */
(function(a){
 function groupWords(words){const rows=[];let group=[];function flush(){if(group.length){rows.push({time:group[0].start,text:group.map(x=>x.text.trim()).join(' '),words:group.map((x,i)=>({...x,text:(i?' ':'')+x.text.trim()}))});group=[];}}for(const w of words){if(group.length&&(group.length>=7||w.start-group.at(-1).end>1))flush();group.push(w);}flush();return rows;}
 function alignPhrase(record,heard,now){if(!record||record.live)return null;const rows=record.timedLines?.length?record.timedLines:a.parseLRC(record.syncedLyrics);if(!rows.length)return null;const flat=rows.flatMap((l,i)=>a.norm(l.text).split(' ').filter(Boolean).map(text=>({text,row:i})));const hw=heard.map(w=>({...w,n:a.norm(w.text)})).filter(w=>w.n&&!w.n.includes(' '));const matches=[];for(let h=0;h+3<hw.length;h++){const seq=hw.slice(h,h+4);for(let i=0;i+3<flat.length;i++){if(!seq.every((w,j)=>w.n===flat[i+j].text))continue;const row=rows[flat[i].row];if(i>0&&flat[i-1].row===flat[i].row)continue;const d=seq[0].start-row.time;if(Math.abs(d)<20&&Math.abs(seq[0].start-now)<60)matches.push({delta:d,row:flat[i].row});}}if(!matches.length)return null;const sorted=matches.sort((x,y)=>x.delta-y.delta);const mid=sorted[Math.floor(sorted.length/2)].delta;if(sorted.some(x=>Math.abs(x.delta-mid)>2))return null;return {delta:mid};}
 a.groupWords=groupWords;a.alignPhrase=alignPhrase;
})(globalThis.SMCore);

/* Align only complete, unambiguous phrases to observed audio timestamps.
   Missing words are never fabricated, and repeated lyrics are checked against known row times. */
(function(a){
 const tokens=s=>a.norm(s).split(' ').filter(Boolean);
 function alignObserved(record,observed){
  if(!record||!Array.isArray(observed))return [];
  const original=record.timedLines?.length?record.timedLines:a.parseLRC(record.syncedLyrics);
  const rows=original.length?original:String(record.plainLyrics||'').split(/\r?\n/).map(text=>({text}));
  const heard=observed.filter(w=>typeof w.text==='string'&&Number.isFinite(w.start)&&Number.isFinite(w.end)&&w.end>w.start).sort((a,b)=>a.start-b.start);
  const h=heard.map(w=>tokens(w.text));const out=[];
  for(let idx=0;idx<rows.length;idx++){
   const line=rows[idx],raw=String(line.text||'').trim();
   if(!raw||/^\[.*\]$/.test(raw))continue;
   const pieces=raw.match(/\S+\s*/gu)||[],wanted=pieces.map(p=>tokens(p));
   // Avoid very short/common phrases and mismatched tokenization.
   if(wanted.length<3||wanted.length>40||wanted.some(t=>t.length!==1))continue;
   const hits=[];
   for(let i=0;i+wanted.length<=heard.length;i++){
    if(!wanted.every((v,j)=>h[i+j].length===1&&v[0]===h[i+j][0]))continue;
    const words=heard.slice(i,i+wanted.length);
    if(words.some((w,j)=>j&&(w.start-words[j-1].end>2||w.start<words[j-1].start)))continue;
    if(Number.isFinite(line.time)&&Math.abs(words[0].start-line.time)>12)continue;
    hits.push(words);
   }
   if(!hits.length)continue;
   // For repeated untimed rows, each observed occurrence is emitted only once.
   for(const hit of hits){
    if(out.some(l=>Math.abs(l.time-hit[0].start)<.25))continue;
    out.push({time:hit[0].start,text:raw,words:hit.map((w,j)=>({text:pieces[j].trim()+(j<pieces.length-1?' ':''),start:w.start,end:w.end})),observed:true});
   }
  }
  return out.sort((x,y)=>x.time-y.time);
 }
 a.alignObserved=alignObserved;
})(globalThis.SMCore);
