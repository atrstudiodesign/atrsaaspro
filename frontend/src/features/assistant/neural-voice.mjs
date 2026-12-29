// One private call owns one worker and audio context. The worker never receives
// credentials and all voice inference occurs on this device.
export function createNeuralVoice({onProgress,onAudio,onEnd,onError}){
 const AudioContext=window.AudioContext||window.webkitAudioContext;
 if(!AudioContext||!window.Worker)throw new Error("unsupported");
 const context=new AudioContext();
 let worker,closed=false,busy=false,done=false,pending=0,nextAt=0,timeout=null;
 const sources=new Set();
 function fail(){
  clearTimeout(timeout);
  if(!closed)onError();
 }
 function complete(){
  if(!closed&&busy&&done&&pending===0){
   busy=false;clearTimeout(timeout);onEnd();
  }
 }
 function resetTimeout(){clearTimeout(timeout);timeout=setTimeout(fail,180000);}
 try{
  worker=new Worker("/mr-atr-neural/engine.mjs",{type:"module",name:"mr-atr-alex"});
  worker.onerror=fail;
  worker.onmessageerror=fail;
  worker.onmessage=({data})=>{
   if(closed||!busy)return;
   resetTimeout();
   if(data.type==="progress"){onProgress(data.percent);return;}
   if(data.type==="ready"){onProgress(null);return;}
   if(data.type==="error"){fail();return;}
   if(data.type==="done"){done=true;complete();return;}
   if(data.type!=="audio")return;
   try{
    const a=data.audio;
    if(!(a instanceof Float32Array)||!a.length||data.sampleRate!==24000)throw new Error("invalid audio");
    const buffer=context.createBuffer(1,a.length,24000);buffer.copyToChannel(a,0);
    const source=context.createBufferSource();source.buffer=buffer;source.connect(context.destination);
    const startAt=Math.max(context.currentTime+0.025,nextAt);
    nextAt=startAt+buffer.duration+0.085;pending++;sources.add(source);
    source.onended=()=>{sources.delete(source);source.disconnect();pending--;complete();};
    onAudio();source.start(startAt);
   }catch{fail();}
  };
  // Resume synchronously from the Ligar click, before performing asynchronous work.
  const resumed=context.resume();
  resumed.catch(fail);
 }catch(error){context.close().catch(()=>{});throw error;}
 return {
  speak(text){
   if(closed||busy)throw new Error("voice busy");
   busy=true;done=false;pending=0;nextAt=0;resetTimeout();
   worker.postMessage({type:"speak",text:String(text).slice(0,6000)});
  },
  close(){
   if(closed)return;closed=true;clearTimeout(timeout);worker.terminate();
   for(const source of sources){source.onended=null;try{source.stop();source.disconnect();}catch{}}
   sources.clear();context.close().catch(()=>{});
  }
 };
}
