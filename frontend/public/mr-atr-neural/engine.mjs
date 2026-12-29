// Local-only inference. No text, audio or credentials are passed to a server.
import {AutoTokenizer,StyleTextToSpeech2Model,Tensor,env} from "./vendor/transformers.min.js";
import {fonemizar} from "./vendor/g2p/index.js";

const REPO="onnx-community/Kokoro-82M-v1.0-ONNX";
const REVISION="1939ad2a8e416c0acfeecc08a694d14ef25f2231";
env.allowLocalModels=false;
env.useBrowserCache=true;
env.backends.onnx.wasm.numThreads=1;
env.backends.onnx.wasm.proxy=false;
env.backends.onnx.wasm.wasmPaths=new URL("./vendor/",import.meta.url).href;
let model,tokenizer,styles,initializing,busy=false;
async function initialize(){
 if(initializing)return initializing;
 initializing=(async()=>{
  const voiceUrl="https://huggingface.co/"+REPO+"/resolve/"+REVISION+"/voices/pm_alex.bin";
  let response;
  const cache=typeof caches!=="undefined"?await caches.open("atr-alex-"+REVISION).catch(()=>null):null;
  response=await cache?.match(voiceUrl);
  if(!response){
   response=await fetch(voiceUrl,{credentials:"omit",referrerPolicy:"no-referrer"});
   if(!response.ok)throw new Error("voice");
   await cache?.put(voiceUrl,response.clone()).catch(()=>{});
  }
  styles=new Float32Array(await response.arrayBuffer());
  if(styles.length!==510*256)throw new Error("voice weights");
  const opts={revision:REVISION};
  [model,tokenizer]=await Promise.all([
   StyleTextToSpeech2Model.from_pretrained(REPO,{...opts,dtype:"q8",device:"wasm",progress_callback:p=>{
    if(p.status==="progress"&&String(p.file).endsWith(".onnx"))self.postMessage({type:"progress",percent:Math.min(99,Math.floor(p.progress||0))});
   }}),
   AutoTokenizer.from_pretrained(REPO,opts),
  ]);
 })();
 return initializing;
}
function chunks(text){
 const words=String(text).replace(/[*#_]/g,"").replace(/\bMr\s+ATR\b/gi,"Mister A T R").slice(0,6000).split(/\s+/).filter(Boolean);
 const result=[];let part="";
 for(const word of words){
  if(part&&part.length+word.length>180){result.push(part);part="";}
  if(word.length>180){if(part){result.push(part);part="";}result.push(...word.match(/.{1,180}/gu)||[]);continue;}
  part+=(part?" ":"")+word;
  if(part.length>=70&&/[.!?]$/.test(word)){result.push(part);part="";}
 }
 if(part)result.push(part);
 return result;
}
self.onmessage=async({data})=>{
 if(data?.type!=="speak"||busy||typeof data.text!=="string")return;
 busy=true;
 try{
  await initialize();
  self.postMessage({type:"ready"});
  for(const text of chunks(data.text)){
   const ipa=fonemizar(text);
   if(!ipa)continue;
   const {input_ids}=tokenizer(ipa,{truncation:true});
   const length=Math.min(Math.max(input_ids.dims.at(-1)-2,0),509);
   const {waveform}=await model({input_ids,style:new Tensor("float32",styles.slice(length*256,length*256+256),[1,256]),speed:new Tensor("float32",[1],[1])});
   const audio=Float32Array.from(waveform.data);
   if(!audio.length||audio.length>24000*60||!audio.every(Number.isFinite))throw new Error("audio");
   self.postMessage({type:"audio",audio,sampleRate:24000},[audio.buffer]);
  }
  self.postMessage({type:"done"});
 }catch{self.postMessage({type:"error"});}
 finally{busy=false;}
};
