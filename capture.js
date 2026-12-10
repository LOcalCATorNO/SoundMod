'use strict';
let stream,context,recorder,clock,token,loop,ownerTab=null,session=0,busy=false,analyser,headroom,filters=[],telemetry,eqGains=Array(10).fill(0),eqEnabled=true,reverb=0,wetGain,dryGain;
function position(c){return c.time+(performance.now()-c.received)/1000*(c.rate||1);}
function valid(c){return c?.playing&&c.key&&performance.now()-c.received<2500;}
let recognitionQueue=[],draining=false;function stop(){ownerTab=null;token='';session++;recognitionQueue=[];draining=false;clearInterval(loop);clearInterval(telemetry);analyser=null;filters=[];headroom=null;if(recorder?.state==='recording')recorder.stop();stream?.getTracks().forEach(t=>t.stop());context?.close().catch(()=>{});stream=null;context=null;clock=null;busy=false;}
async function checkToken(value){if(!/^[a-f0-9]{32,64}$/i.test(value||''))throw Error('Введи токен из локального сервера');const ping=await fetch('http://127.0.0.1:8765/health',{headers:{'X-SoundMod-Token':value},signal:AbortSignal.timeout(3000)});if(!ping.ok||!(await ping.json()).ready)throw Error('Локальный сервер или токен недоступен');}
function record(){
 if(!token||!stream||recorder?.state==='recording'||!valid(clock))return;
 const start=position(clock),key=clock.key,at=performance.now(),generation=session,rate=clock.rate||1;
 let invalid=false;const chunks=[];const r=new MediaRecorder(stream,{mimeType:'audio/webm;codecs=opus',audioBitsPerSecond:64000});recorder=r;
 r.ondataavailable=e=>{if(e.data.size)chunks.push(e.data);};
 const watch=setInterval(()=>{if(!valid(clock)||clock.key!==key||Math.abs(position(clock)-(start+(performance.now()-at)/1000*rate))>1.5){invalid=true;if(r.state==='recording')r.stop();}},200);
 const timer=setTimeout(()=>{if(r.state==='recording')r.stop();},6000);
 r.onstop=()=>{clearInterval(watch);clearTimeout(timer);if(recorder===r)recorder=null;if(invalid||generation!==session||!chunks.length||clock?.key!==key)return;
  recognitionQueue=recognitionQueue.filter(x=>x.key===key&&x.generation===generation);
  // Bound memory/backlog when CPU cannot keep up. Never queue obsolete tracks.
  if(recognitionQueue.length>=4)recognitionQueue.shift();
  recognitionQueue.push({blob:new Blob(chunks,{type:'audio/webm'}),key,start,rate,generation});
  drainRecognition();
 };r.start();
}
async function drainRecognition(){
 if(draining)return;draining=true;const gen=session;
 try{while(recognitionQueue.length&&gen===session){
  const job=recognitionQueue.shift();if(job.key!==clock?.key||job.generation!==session)continue;
  try{const response=await fetch('http://127.0.0.1:8765/transcribe',{method:'POST',headers:{'X-SoundMod-Token':token,'Content-Type':'audio/webm'},body:job.blob,signal:AbortSignal.timeout(90000)});
   if(!response.ok)throw Error('Local recognition '+response.status);const data=await response.json();
   if(gen===session&&job.key===clock?.key)await chrome.runtime.sendMessage({type:'sm-audio-result',key:job.key,words:(data.words||[]).map(w=>({...w,start:job.start+w.start*job.rate,end:job.start+w.end*job.rate}))});
  }catch(e){console.warn('SoundMod local recognition',e);}
 }}finally{if(gen===session){draining=false;if(recognitionQueue.length)drainRecognition();}}
}
chrome.runtime.onMessage.addListener((m,s,reply)=>{if(m.target!=='sm-offscreen')return false;if(m.type==='capture-status'){reply({ok:true,active:!!stream?.getAudioTracks().some(t=>t.readyState==='live'),tabId:ownerTab,recognition:!!token});return false;}if(m.type==='recognition'){(async()=>{try{if(!stream?.getAudioTracks().some(t=>t.readyState==='live')||m.tabId!==ownerTab)throw Error('Нет активного потока для этой вкладки');if(m.token)await checkToken(m.token);session++;recognitionQueue=[];draining=false;token=m.token||'';if(recorder?.state==='recording')recorder.stop();reply({ok:true,recognition:!!token});}catch(e){reply({ok:false,error:String(e.message||e)});}})();return true;}if(m.type==='lab-status'){reply({ok:!!stream,enabled:eqEnabled,gains:eqGains.slice(),active:!!stream});return false;}if(m.type==='eq'){if(!stream||!Array.isArray(m.gains)||m.gains.length!==10||m.gains.some(v=>!Number.isFinite(v)||Math.abs(v)>12)){reply({ok:false,error:'Audio Lab не активен или параметры неверны'});return false;}eqGains=m.gains.slice();eqEnabled=!!m.enabled;reverb=Math.max(0,Math.min(.35,Number(m.reverb)||0));applyEQ();reply({ok:true,gains:eqGains,enabled:eqEnabled});return false;}if(m.type==='clock'){clock={...m.clock,received:performance.now()};reply({ok:true});return false;}if(m.type==='stop'){stop();reply({ok:true});return false;}if(m.type==='start'){(async()=>{try{stop();if(m.token)await checkToken(m.token);token=m.token||'';ownerTab=m.tabId;stream=await navigator.mediaDevices.getUserMedia({audio:{mandatory:{chromeMediaSource:'tab',chromeMediaSourceId:m.streamId}},video:false});context=new AudioContext();connectLab(stream);await context.resume();telemetry=setInterval(publishLab,100);stream.getAudioTracks()[0].addEventListener('ended',()=>{stop();chrome.runtime.sendMessage({type:'sm-capture-ended'}).catch(()=>{});});loop=setInterval(record,160);reply({ok:true});}catch(e){stop();reply({ok:false,error:e.message});}})();return true;}return false;});

const frequencies=[31,63,125,250,500,1000,2000,4000,8000,16000];
function connectLab(media){
 const source=context.createMediaStreamSource(media);
 headroom=context.createGain();let node=source;node.connect(headroom);node=headroom;
 filters=frequencies.map((frequency,i)=>{const filter=context.createBiquadFilter();filter.type=i===0?'lowshelf':i===9?'highshelf':'peaking';filter.frequency.value=Math.min(frequency,context.sampleRate*.46);filter.Q.value=1.1;node.connect(filter);node=filter;return filter;});
 analyser=context.createAnalyser();analyser.fftSize=2048;analyser.smoothingTimeConstant=.73;analyser.minDecibels=-90;analyser.maxDecibels=-12;dryGain=context.createGain();wetGain=context.createGain();const convolver=context.createConvolver();const frames=Math.floor(context.sampleRate*1.35);const impulse=context.createBuffer(2,frames,context.sampleRate);let seed=82711;for(let ch=0;ch<2;ch++){const d=impulse.getChannelData(ch);for(let i=0;i<frames;i++){seed=(Math.imul(seed,1664525)+1013904223)>>>0;d[i]=(seed/2147483648-1)*Math.pow(1-i/frames,3.8)*.5;}}convolver.buffer=impulse;node.connect(dryGain);dryGain.connect(analyser);node.connect(convolver);convolver.connect(wetGain);wetGain.connect(analyser);
 const limiter=context.createDynamicsCompressor();limiter.threshold.value=-2;limiter.knee.value=0;limiter.ratio.value=12;limiter.attack.value=.003;limiter.release.value=.15;analyser.connect(limiter);limiter.connect(context.destination);applyEQ();
}
function applyEQ(){
 if(!headroom||!context)return;const now=context.currentTime,gains=eqEnabled?eqGains:Array(10).fill(0);
 const max=Math.max(0,...gains);headroom.gain.setTargetAtTime(Math.pow(10,-max/20),now,.045);
 filters.forEach((f,i)=>f.gain.setTargetAtTime(gains[i],now,.045));dryGain?.gain.setTargetAtTime(1-reverb*.7,now,.08);wetGain?.gain.setTargetAtTime(reverb,now,.08);
}
function publishLab(){
 if(!analyser||!context||context.state!=='running')return;
 const bins=new Uint8Array(analyser.frequencyBinCount),samples=new Uint8Array(analyser.fftSize);analyser.getByteFrequencyData(bins);analyser.getByteTimeDomainData(samples);
 const spectrum=Array.from({length:64},(_,i)=>{const a=Math.max(1,Math.floor(25*Math.pow(720,i/64)*analyser.fftSize/context.sampleRate)),b=Math.max(a+1,Math.ceil(25*Math.pow(720,(i+1)/64)*analyser.fftSize/context.sampleRate));let max=0;for(let j=a;j<Math.min(b,bins.length);j++)max=Math.max(max,bins[j]);return max;});
 const wave=Array.from({length:128},(_,i)=>samples[i*16]);const rms=Math.sqrt(samples.reduce((sum,v)=>sum+((v-128)/128)**2,0)/samples.length);
 chrome.runtime.sendMessage({type:'sm-lab-frame',frame:{spectrum,wave,rms}}).catch(()=>{});
}
