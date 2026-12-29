// Start playing a short first phrase while the worker generates the rest.
export function speechChunks(text){
 const words=String(text).replace(/[*#_]/g,"").replace(/\bMr\s+ATR\b/gi,"Mister A T R").slice(0,6000).split(/\s+/).filter(Boolean);
 const result=[];let part="";
 const max=()=>result.length?120:58;
 for(const word of words){
  if(part&&part.length+1+word.length>max()){result.push(part);part="";}
  if(word.length>max()){if(part){result.push(part);part="";}result.push(...word.match(/.{1,58}/gu)||[]);continue;}
  part+=(part?" ":"")+word;
  if(part.length>=(result.length?35:12)&&/[.!?;:]$/.test(word)){result.push(part);part="";}
 }
 if(part)result.push(part);
 return result;
}
