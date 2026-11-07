import { DEFAULT_HUNTER_MODEL, DEFAULT_GEMINI_MODEL, FALLBACK_GATEWAY_MODEL, geminiClient, geminiOptions, osmSearch, placesSearch, gatewayClient, intelligenceError, generateGeminiCompat } from './intelligence.mjs';
import { fail, text } from './core.mjs';
import { generateText } from 'ai';

export async function connectionState(ctx, db, env) {
  const rows=await db('/rest/v1/platform_integrations?provider=eq.lead_hunter&select=config,secret_refs,status,updated_at');
  const row=rows?.[0] || {}, config=row.config || {}, refs=row.secret_refs || {};
  const gatewayAuth=Boolean(refs.gateway_api_key || env.AI_GATEWAY_API_KEY || env.VERCEL_OIDC_TOKEN);
  const tavilyAuth=Boolean(refs.tavily_api_key || env.TAVILY_API_KEY);
  const geminiAuth=Boolean(refs.gemini_api_key || env.GEMINI_API_KEY);
  const placesAuth=Boolean(refs.google_places_api_key || env.GOOGLE_PLACES_API_KEY);
  const resendAuth=Boolean(refs.resend_api_key || env.RESEND_API_KEY);
  const resendWebhookAuth=Boolean(refs.resend_webhook_secret || env.RESEND_WEBHOOK_SECRET);
  const hunterWebhookAuth=Boolean(refs.hunter_webhook_secret || env.HUNTER_WEBHOOK_SECRET);
  const legacy=Boolean(env.HUNTER_DISCOVERY_URL && env.HUNTER_DISCOVERY_KEY);
  const freeMode=config.free_mode===true;
  const provider=freeMode?'osm':(['osm','places','gateway','tavily','custom'].includes(config.search_provider)?config.search_provider:legacy?'custom':'places');
  const aiProvider=freeMode?'none':config.ai_provider==='none'?'none':config.ai_provider==='gateway'?'gateway':config.ai_provider==='gemini'?'gemini':provider==='places'?'gemini':'none';
  const model=text(config.model || (aiProvider==='gemini'?env.GEMINI_MODEL || DEFAULT_GEMINI_MODEL:aiProvider==='gateway'?env.AI_GATEWAY_MODEL || FALLBACK_GATEWAY_MODEL:'none'),160);
  const ready=provider==='osm'?true:provider==='places'?placesAuth:provider==='custom'?legacy:provider==='gateway'?gatewayAuth:tavilyAuth&&gatewayAuth;
  return {refs,config,provider,model,aiProvider,gemini_auth:geminiAuth,places_auth:placesAuth,gateway_auth:gatewayAuth,tavily_auth:tavilyAuth,ready,
    safe:{free_mode:freeMode,search_provider:provider,ai_provider:aiProvider,model,search_ready:ready,ai_ready:aiProvider==='none'?false:aiProvider==='gemini'?geminiAuth:gatewayAuth,
      gemini_credential_configured:geminiAuth,google_places_credential_configured:placesAuth,resend_credential_configured:resendAuth,email_ready:resendAuth&&Boolean(config.resend_from_email),resend_webhook_configured:resendWebhookAuth,hunter_webhook_configured:hunterWebhookAuth,resend_webhook_id:text(config.resend_webhook_id,160),resend_from_email:text(config.resend_from_email || env.RESEND_FROM_EMAIL,254),resend_from_name:text(config.resend_from_name || 'ATR Studio',120),
      gateway_credential_configured:Boolean(refs.gateway_api_key || env.AI_GATEWAY_API_KEY),
      vercel_auth_available:Boolean(env.VERCEL_OIDC_TOKEN),tavily_credential_configured:tavilyAuth,custom_configured:legacy,
      auto_validate:config.auto_validate!==false,auto_ai:config.auto_ai===true,updated_at:row.updated_at || null,
      limits:{searches:ctx.config.daily_search_limit,audits:ctx.config.daily_audit_limit || 100},
    }};
}
export async function connectionSecrets(state,rpc,env) {
  const read=async key=>state.refs[key]?String(await rpc('read_integration_secret',{secret_name:state.refs[key]}) || ''):'';
  return {geminiKey:(await read('gemini_api_key')) || env.GEMINI_API_KEY || '',placesKey:(await read('google_places_api_key')) || env.GOOGLE_PLACES_API_KEY || '',gatewayKey:(await read('gateway_api_key')) || env.AI_GATEWAY_API_KEY || '',tavilyKey:(await read('tavily_api_key')) || env.TAVILY_API_KEY || '',resendKey:(await read('resend_api_key')) || env.RESEND_API_KEY || '',resendWebhookSecret:(await read('resend_webhook_secret')) || env.RESEND_WEBHOOK_SECRET || '',hunterWebhookSecret:(await read('hunter_webhook_secret')) || env.HUNTER_WEBHOOK_SECRET || ''};
}
export function connectionPayload(body) {
  const freeMode=body.free_mode!==false;
  const searchProvider=freeMode?'osm':body.search_provider;
  if (!['osm','places','gateway','tavily','custom'].includes(searchProvider)) fail('Selecione uma fonte de busca válida.');
  const aiProvider=freeMode?'none':body.ai_provider==='none'?'none':body.ai_provider==='gateway'?'gateway':body.ai_provider==='gemini'?'gemini':searchProvider==='places'?'gemini':'none';
  const model=freeMode?'none':text(body.model,160);
  if (aiProvider!=='none' && !(aiProvider==='gemini'?/^gemini-[a-z0-9._-]+$/i:/^[a-z0-9-]+\/[a-z0-9._-]+$/i).test(model)) fail('Modelo inválido. Use o identificador completo do catálogo.');
  const secrets={};
  for (const key of ['gemini_api_key','google_places_api_key','gateway_api_key','tavily_api_key','resend_api_key','resend_webhook_secret','hunter_webhook_secret']) {
    const value=String(body[key] || '').trim();
    if (value && (value.length<12 || value.length>8192)) fail('Credencial inválida.');
    if (value) secrets[key]=value;
  }
  if (typeof body.auto_validate!=='boolean' || typeof body.auto_ai!=='boolean') fail('Configuração de auditoria inválida.');
  const resendFromEmail=text(body.resend_from_email,254), resendFromName=text(body.resend_from_name || 'ATR Studio',120);
  if (resendFromEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(resendFromEmail)) fail('E-mail remetente inválido.');
  return {config:{free_mode:freeMode,search_provider:searchProvider,ai_provider:aiProvider,model,auto_validate:body.auto_validate,auto_ai:freeMode?false:body.auto_ai,resend_from_email:resendFromEmail,resend_from_name:resendFromName,resend_webhook_id:text(body.resend_webhook_id,160)},secrets};
}
export async function testConnection(state,secrets,{fetchImpl=fetch,generate=generateText,client=state.aiProvider==='gemini'?geminiClient(secrets.geminiKey):gatewayClient(secrets.gatewayKey)}={}) {
  if (state.aiProvider!=='none' && !(state.aiProvider==='gemini'?state.gemini_auth:state.gateway_auth)) fail('Configure a chave da IA selecionada no painel.',503);
  const aiTest = (async () => {
    if(state.aiProvider==='none') return 'disabled';
    if(state.aiProvider==='gemini'){
      const callGemini=async(model,timeoutMs)=>{
        const response=await fetchImpl(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,{
          method:'POST',redirect:'error',signal:AbortSignal.timeout(timeoutMs),
          headers:{'Content-Type':'application/json','x-goog-api-key':secrets.geminiKey},
          body:JSON.stringify({contents:[{role:'user',parts:[{text:'Responda apenas OK.'}]}],generationConfig:{maxOutputTokens:64}})
        });
        const payload=await response.json().catch(()=>({}));
        if(response.ok){
          const txt=(payload?.candidates?.[0]?.content?.parts || []).map(p=>p?.text||'').join('').trim();
          if(txt)return {ok:true,status:'responded',model};
        }
        const message=String(payload?.error?.message || payload?.message || 'Gemini REST request failed').slice(0,500);
        throw Object.assign(new Error(message),{statusCode:response.status || 502,providerMessage:message});
      };
      let primaryError;
      try{return (await callGemini(state.model,30000)).status;}
      catch(error){primaryError=error;}
      if(state.gateway_auth){
        const gateway=gatewayClient(secrets.gatewayKey);
        const result=await generate({model:gateway(FALLBACK_GATEWAY_MODEL),prompt:'Responda apenas OK.',maxOutputTokens:64,maxRetries:0,abortSignal:AbortSignal.timeout(20000)});
        if(result.text?.trim())return 'fallback_responded';
      }
      throw primaryError;
    }
    const result=await generate({model:client(state.model),prompt:'Responda apenas OK.',maxOutputTokens:64,maxRetries:0,abortSignal:AbortSignal.timeout(12000)});
    if (!result.text?.trim()) throw Object.assign(new Error('Empty AI response'),{statusCode:502});
    return 'responded';
  })();
  const searchTest = (async () => {
    if(state.provider==='osm') { await osmSearch({product:{code:'atr-sites',name:'Sites & Landing Pages'},niche:'assistência técnica',region:'São Paulo',radiusKm:5,limit:1,fetchImpl,timeoutMs:12000}); return 'responded'; }
    if(state.provider==='places'){
      await placesSearch({key:secrets.placesKey,niche:'ATR Studio',region:'São Paulo',limit:1,fetchImpl,timeoutMs:10000});
      return 'responded';
    }
    if (state.provider==='tavily') {
      if (!secrets.tavilyKey) fail('Chave Tavily não configurada.',503);
      const response=await fetchImpl('https://api.tavily.com/search',{method:'POST',redirect:'error',signal:AbortSignal.timeout(10000),headers:{Authorization:`Bearer ${secrets.tavilyKey}`,'Content-Type':'application/json'},body:JSON.stringify({query:'site:atrstudio.com.br ATR Studio',max_results:1,include_answer:false})});
      if (!response.ok) throw Object.assign(new Error('Search test failed'),{statusCode:response.status});
      return 'responded';
    }
    return 'not_tested';
  })();
  const [aiResult,searchResult]=await Promise.allSettled([aiTest,searchTest]);
  const ai=aiResult.status==='fulfilled'?{ok:true,status:aiResult.value}:{ok:false,error:(aiResult.reason?.statusCode===400?text(aiResult.reason?.message||'Requisição inválida do Gemini.',500):intelligenceError(aiResult.reason)),status_code:aiResult.reason?.statusCode || aiResult.reason?.status || null};
  const search=searchResult.status==='fulfilled'?{ok:true,status:searchResult.value}:{ok:false,error:intelligenceError(searchResult.reason),status_code:searchResult.reason?.statusCode || searchResult.reason?.status || null};
  if(!ai.ok || !search.ok) {
    const parts=[];
    if(!ai.ok)parts.push(`IA: ${ai.error}`);
    if(!search.ok)parts.push(`Busca: ${search.error}`);
    return {ok:false,ai,search,model:state.model,checked_at:new Date().toISOString(),message:parts.join(' | ')};
  }
  return {ok:true,ai,search,model:state.model,checked_at:new Date().toISOString()};
}
