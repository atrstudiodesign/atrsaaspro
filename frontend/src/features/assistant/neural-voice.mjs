// One private call owns one worker and audio context. Text and speech synthesis stay local.
export function createNeuralVoice({onProgress,onReady=()=>{},onAudio,onEnd,onError}){
 const AudioContext=window.AudioContext||window.webkitAudioContext;
 if(!AudioContext||!window.Worker)throw new Error("unsupported");
 const context=new AudioContext();
 let worker,closed=false,busy=false,ready=false,failed=false,done=false,pending=0,nextAt=0,timeout=null;
 const sources=new Set();
 function fail(stage="audio"){
  clearTimeout(timeout);
  if(!closed&&!failed){failed=true;onError(typeof stage==="string"?stage:"audio");}
 }
 function complete(){
  if(!closed&&busy&&done&&pending===0){
   busy=false;clearTimeout(timeout);onEnd();
  }
 }
 function resetTimeout(){clearTimeout(timeout);timeout=setTimeout(()=>fail(ready?"synthesis":"download"),ready?75000:180000);}
 try{
  worker=new Worker("/mr-atr-neural/engine.mjs",{type:"module",name:"mr-atr-alex"});
  worker.onerror=()=>fail("worker");
  worker.onmessageerror=()=>fail("worker");
  worker.onmessage=({data})=>{
   if(closed||failed)return;
   if(data.type==="progress"){resetTimeout();onProgress(data.percent);return;}
   if(data.type==="ready"){
    if(!ready){ready=true;onProgress(null);onReady();}
    if(busy)resetTimeout();else clearTimeout(timeout);
    return;
   }
   if(data.type==="error"){fail(data.stage||"synthesis");return;}
   if(!busy)return;
   resetTimeout();
   if(data.type==="done"){done=true;complete();return;}
   if(data.type!=="audio")return;
   try{
    const a=data.audio;
    if(!(a instanceof Float32Array)||!a.length||data.sampleRate!==24000)throw new Error("invalid audio");
    const buffer=context.createBuffer(1,a.length,24000);buffer.copyToChannel(a,0);
    const source=context.createBufferSource();source.buffer=buffer;source.connect(context.destination);
    const startAt=Math.max(context.currentTime+0.025,nextAt);
    nextAt=startAt+buffer.duration+0.055;pending++;sources.add(source);
    source.onended=()=>{sources.delete(source);source.disconnect();pending--;complete();};
    onAudio();source.start(startAt);
   }catch{fail("audio");}
  };
  // Open the audio context on the Ligar user gesture, and warm the model concurrently
  // with the first recognition turn. Never require a generated greeting before listening.
  context.resume().catch(()=>fail("audio"));
  resetTimeout();worker.postMessage({type:"prepare"});
 }catch(error){worker?.terminate();context.close().catch(()=>{});throw error;}
 return {
  speak(text){
   if(closed||busy||failed)throw new Error("voice busy");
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
