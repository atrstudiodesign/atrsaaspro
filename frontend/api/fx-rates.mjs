import { candidateDays,fxSourceUrl,parseBcbClosingCsv,validateFxQuote } from "../src/lib/fx-rates.mjs";
export const FX_ORIGINS=Object.freeze(["https://saas.atrstudio.com.br","https://atrsaaspro.vercel.app","https://bellapdvpro.vercel.app","https://adegapro.vercel.app","https://os.atrstudio.com.br","https://atrstudio.com.br"]);
export function makeHandler({fetcher=fetch,clock=()=>new Date()}={}) {
 let cached=null, fetchedAt=0, inflight=null, failedAt=0;
 const hour=60*60*1000;
 async function fetchClosing(now) {
   // One request sequence, at most four business days; only fixed official host and date paths.
   for(const day of candidateDays(now).slice(0,4)) {
     try {
       const result=await fetcher(fxSourceUrl(day),{redirect:"error",signal:AbortSignal.timeout(5000),headers:{Accept:"text/csv, application/octet-stream"}});
       if(!result.ok)continue;
       const content=await result.text();
       return parseBcbClosingCsv(content,day,now);
     } catch { /* holiday or unavailable provider: previous published bulletin only */ }
   }
   throw Error("Cotação indisponível");
 }
 return async(req,res)=>{
   res.setHeader("X-Content-Type-Options","nosniff");
   res.setHeader("Cache-Control","no-store");
   res.setHeader("Vary","Origin");
   const origin=req.headers?.origin;
   if(origin!==undefined&&!FX_ORIGINS.includes(origin))return res.status(403).json({error:"Origem não permitida."});
   if(origin){res.setHeader("Access-Control-Allow-Origin",origin);res.setHeader("Access-Control-Allow-Methods","GET, OPTIONS");}
   if(req.method==="OPTIONS"&&origin){res.setHeader("Access-Control-Allow-Headers","Accept");res.setHeader("Access-Control-Max-Age","3600");return res.status(204).end();}
   if(req.method!=="GET"){res.setHeader("Allow","GET, OPTIONS");return res.status(405).json({error:"Método não permitido."});}
   const now=clock(), ms=now.getTime();
   if(cached&&validateFxQuote(cached,now)&&ms-fetchedAt<hour){res.setHeader("Cache-Control","public, max-age=300, s-maxage=1800");return res.status(200).json(cached);}
   if(failedAt&&ms-failedAt<300000){if(cached&&validateFxQuote(cached,now)){res.setHeader("Cache-Control","public,max-age=60,s-maxage=300");return res.status(200).json(cached);}return res.status(503).json({error:"Cotação indisponível. Preços em BRL continuam válidos."});}
   if(!inflight)inflight=fetchClosing(now).then(q=>{cached=q;fetchedAt=ms;failedAt=0;return q;}).catch(e=>{failedAt=ms;throw e;}).finally(()=>{inflight=null;});
   try{const q=await inflight;res.setHeader("Cache-Control","public, max-age=300, s-maxage=1800");return res.status(200).json(q);}
   catch{if(cached&&validateFxQuote(cached,now)){res.setHeader("Cache-Control","public,max-age=60,s-maxage=300");return res.status(200).json(cached);}return res.status(503).json({error:"Cotação indisponível. Preços em BRL continuam válidos."});}
 };
}
export default makeHandler();
