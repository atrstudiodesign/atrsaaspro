/* Non-blocking asset preparation for the public SaaS landing page. */
const fs = require("node:fs");
const path = require("node:path");
const https = require("node:https");
const output = path.join(__dirname, "../public/images/features");
const photos = [
  "photo-1521791136064-7986c2920216",
  "photo-1556742049-0cfed4f6a45d",
  "photo-1554224155-6726b3ff858f",
  "photo-1521737711867-e3b97375f902",
  "photo-1551288049-bebda4e38f71",
  "photo-1486406146926-c627a92ad1ab"
];
fs.mkdirSync(output,{recursive:true});
function download(id,index){
  const target=path.join(output,(index+1)+".jpg");
  if(fs.existsSync(target)&&fs.statSync(target).size>1000)return Promise.resolve(true);
  return new Promise(resolve=>{
    const url="https://images.unsplash.com/"+id+"?w=700&q=80&fit=crop";
    const request=https.get(url,{timeout:8000,headers:{"User-Agent":"ATR-SaaS-Build/1.0"}},response=>{
      if(response.statusCode!==200 || !(response.headers["content-type"]||"").startsWith("image/")){response.resume();resolve(false);return;}
      const chunks=[];let bytes=0;
      response.on("data",chunk=>{bytes+=chunk.length;if(bytes<=2_000_000)chunks.push(chunk);else response.destroy();});
      response.on("end",()=>{if(bytes>1000&&bytes<=2_000_000){fs.writeFileSync(target,Buffer.concat(chunks));resolve(true);}else resolve(false);});
      response.on("error",()=>resolve(false));
    });
    request.on("timeout",()=>request.destroy());
    request.on("error",()=>resolve(false));
  });
}
Promise.all(photos.map(download)).then(results=>{
  fs.writeFileSync(path.join(output,"manifest.json"),JSON.stringify(results));
  process.stdout.write("Landing photo cache: "+results.filter(Boolean).length+"/"+photos.length+" assets available locally\n");
}).catch(error=>{console.warn("Optional landing photo cache unavailable:",error.message);process.exitCode=0;});
