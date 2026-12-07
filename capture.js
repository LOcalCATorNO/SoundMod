'use strict';
let stream,context,recorder,clock,token,loop,session=0,busy=false,analyser,headroom,filters=[],telemetry,eqGains=Array(10).fill(0),eqEnabled=true;
function position(c){return c.time+(performance.now()-c.received)/1000;}
function valid(c){return c?.playing&&c.key&&!c.hasWordTiming&&performance.now()-c.received<2500;}
function stop(){session++;clearInterval(loop);clearInterval(telemetry);analyser=null;filters=[];headroom=null;if(recorder?.state==='recording')recorder.stop();stream?.getTracks().forEach(t=>t.stop());context?.close().catch(()=>{});stream=null;context=null;clock=null;busy=false;}
function record(){if(!token||!stream||busy||recorder?.state==='recording'||!valid(clock))return;const start=position(clock),key=clock.key,at=performance.now(),generation=session;let invalid=false;const chunks=[];const r=new MediaRecorder(stream,{mimeType:'audio/webm;codecs=opus',audioBitsPerSecond:64000});recorder=r;r.ondataavailable=e=>{if(e.data.size)chunks.push(e.data);};const watch=setInterval(()=>{if(!valid(clock)||clock.key!==key||Math.abs(position(clock)-(start+(performance.now()-at)/1000))>1.5){invalid=true;if(r.state==='recording')r.stop();}},200);const timer=setTimeout(()=>{if(r.state==='recording')r.stop();},9000);r.onstop=async()=>{clearInterval(watch);clearTimeout(timer);if(invalid||generation!==session||!chunks.length||!valid(clock)||clock.key!==key)return;busy=true;try{const resp=await fetch('http://127.0.0.1:8765/transcribe',{method:'POST',headers:{'X-SoundMod-Token':token,'Content-Type':'audio/webm'},body:new Blob(chunks,{type:'audio/webm'}),signal:AbortSignal.timeout(90000)});if(!resp.ok)throw Error('Local recognition '+resp.status);const data=await resp.json();if(generation===session&&clock?.key===key)await chrome.runtime.sendMessage({type:'sm-audio-result',key,words:(data.words||[]).map(w=>({...w,start:w.start+start,end:w.end+start}))});}catch(e){console.warn('SoundMod local recognition',e);}finally{if(generation===session)busy=false;}};r.start();}
chrome.runtime.onMessage.addListener((m,s,reply)=>{if(m.target!=='sm-offscreen')return false;if(m.type==='lab-status'){reply({ok:!!stream,enabled:eqEnabled,gains:eqGains.slice(),active:!!stream});return false;}if(m.type==='eq'){if(!stream||!Array.isArray(m.gains)||m.gains.length!==10||m.gains.some(v=>!Number.isFinite(v)||Math.abs(v)>12)){reply({ok:false,error:'Audio Lab не активен или параметры неверны'});return false;}eqGains=m.gains.slice();eqEnabled=!!m.enabled;applyEQ();reply({ok:true,gains:eqGains,enabled:eqEnabled});return false;}if(m.type==='clock'){clock={...m.clock,received:performance.now()};reply({ok:true});return false;}if(m.type==='stop'){stop();reply({ok:true});return false;}if(m.type==='start'){(async()=>{try{stop();token=m.token;if(token){const ping=await fetch('http://127.0.0.1:8765/health',{headers:{'X-SoundMod-Token':token},signal:AbortSignal.timeout(3000)});if(!ping.ok)throw Error('Локальный сервер или токен недоступен');}stream=await navigator.mediaDevices.getUserMedia({audio:{mandatory:{chromeMediaSource:'tab',chromeMediaSourceId:m.streamId}},video:false});context=new AudioContext();connectLab(stream);await context.resume();telemetry=setInterval(publishLab,100);stream.getAudioTracks()[0].addEventListener('ended',()=>{stop();chrome.runtime.sendMessage({type:'sm-capture-ended'}).catch(()=>{});});loop=setInterval(record,400);reply({ok:true});}catch(e){stop();reply({ok:false,error:e.message});}})();return true;}return false;});

const frequencies=[31,63,125,250,500,1000,2000,4000,8000,16000];
function connectLab(media){
 const source=context.createMediaStreamSource(media);
 headroom=context.createGain();let node=source;node.connect(headroom);node=headroom;
 filters=frequencies.map((frequency,i)=>{const filter=context.createBiquadFilter();filter.type=i===0?'lowshelf':i===9?'highshelf':'peaking';filter.frequency.value=Math.min(frequency,context.sampleRate*.46);filter.Q.value=1.1;node.connect(filter);node=filter;return filter;});
 analyser=context.createAnalyser();analyser.fftSize=2048;analyser.smoothingTimeConstant=.73;analyser.minDecibels=-90;analyser.maxDecibels=-12;node.connect(analyser);
 const limiter=context.createDynamicsCompressor();limiter.threshold.value=-2;limiter.knee.value=0;limiter.ratio.value=12;limiter.attack.value=.003;limiter.release.value=.15;analyser.connect(limiter);limiter.connect(context.destination);applyEQ();
}
function applyEQ(){
 if(!headroom||!context)return;const now=context.currentTime,gains=eqEnabled?eqGains:Array(10).fill(0);
 const max=Math.max(0,...gains);headroom.gain.setTargetAtTime(Math.pow(10,-max/20),now,.045);
 filters.forEach((f,i)=>f.gain.setTargetAtTime(gains[i],now,.045));
}
function publishLab(){
 if(!analyser||!context||context.state!=='running')return;
 const bins=new Uint8Array(analyser.frequencyBinCount),samples=new Uint8Array(analyser.fftSize);analyser.getByteFrequencyData(bins);analyser.getByteTimeDomainData(samples);
 const spectrum=Array.from({length:64},(_,i)=>{const a=Math.max(1,Math.floor(25*Math.pow(720,i/64)*analyser.fftSize/context.sampleRate)),b=Math.max(a+1,Math.ceil(25*Math.pow(720,(i+1)/64)*analyser.fftSize/context.sampleRate));let max=0;for(let j=a;j<Math.min(b,bins.length);j++)max=Math.max(max,bins[j]);return max;});
 const wave=Array.from({length:128},(_,i)=>samples[i*16]);const rms=Math.sqrt(samples.reduce((sum,v)=>sum+((v-128)/128)**2,0)/samples.length);
 chrome.runtime.sendMessage({type:'sm-lab-frame',frame:{spectrum,wave,rms}}).catch(()=>{});
}
