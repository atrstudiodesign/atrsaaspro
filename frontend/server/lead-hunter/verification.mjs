import http from 'node:http';
import https from 'node:https';
import { lookup, resolveMx } from 'node:dns/promises';
import { isIP } from 'node:net';
import { createHash } from 'node:crypto';
import { fail, text, productPlaybook } from './core.mjs';

export const normalizeText = value => String(value || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
async function bounded(promise, milliseconds=3000) {
  let timer;
  try {return await Promise.race([promise,new Promise((_,reject)=>{timer=setTimeout(()=>reject(new Error('Tempo limite na consulta DNS.')),milliseconds);})]);}
  finally {clearTimeout(timer);}
}
const canonicalPhone = value => { const n = String(value || '').replace(/\D/g, ''); return [10,11].includes(n.length) ? `55${n}` : n; };
export function publicAddress(address) {
  if (isIP(address) === 4) {
    const [a,b] = address.split('.').map(Number);
    return !(a === 0 || a === 10 || a === 127 || a >= 224 || (a === 100 && b >= 64 && b <= 127)
      || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && [0,168].includes(b))
      || (a === 198 && [18,19,51].includes(b)) || (a === 203 && b === 0));
  }
  if (isIP(address) === 6) return /^[23][0-9a-f]{3}:/i.test(address) && !/^2001:(?:0*:|db8:)/i.test(address) && !/^2002:/i.test(address) && !address.includes('.');
  return false;
}
export async function publicTarget(value, lookupImpl = lookup) {
  let url;
  try { url = new URL(value); } catch { fail('URL de verificação inválida.'); }
  const host = url.hostname.replace(/^\[|\]$/g, '');
  if (!['https:','http:'].includes(url.protocol) || url.username || url.password || (url.port && !['80','443'].includes(url.port))
    || /(^localhost$|\.(localhost|local|internal|lan|home|arpa)$)/i.test(host)) fail('Destino não permitido para verificação.');
  const addresses = isIP(host) ? [{ address: host, family: isIP(host) }] : await bounded(lookupImpl(host, { all: true, verbatim: true }));
  if (!addresses.length || addresses.some(a => !publicAddress(a.address))) fail('Destino não público bloqueado.');
  return { url, address: addresses[0] };
}
export async function readPublicPage(value, { lookupImpl = lookup, requestImpl } = {}) {
  let next = value;
  const deadline = Date.now() + 10000;
  for (let hop = 0; hop <= 3; hop++) {
    const { url, address } = await publicTarget(next, lookupImpl);
    const result = await new Promise((resolve, reject) => {
      const request = requestImpl || (url.protocol === 'https:' ? https.request : http.request);
      const req = request(url, {
        method: 'GET', agent: false,
        headers: { 'User-Agent': 'ATRStudioLeadVerifier/1.0', Accept: 'text/html,application/xhtml+xml', 'Accept-Encoding': 'identity' },
        // Pin the validated DNS result: do not resolve a second time when opening the socket.
        lookup: (_host, options, callback) => options?.all ? callback(null,[address]) : callback(null,address.address,address.family),
      }, res => {
        if ([301,302,303,307,308].includes(res.statusCode)) { res.resume(); resolve({ redirect: res.headers.location }); return; }
        if (res.statusCode < 200 || res.statusCode >= 300) { res.resume(); reject(new Error(`Fonte retornou HTTP ${res.statusCode}.`)); return; }
        if (!/text\/html|application\/xhtml\+xml/i.test(String(res.headers['content-type'] || ''))) { res.resume(); reject(new Error('A fonte não retornou uma página HTML verificável.')); return; }
        const chunks = []; let size = 0;
        res.on('data', chunk => { size += chunk.length; if (size > 512000) { req.destroy(new Error('Página excedeu o limite de verificação.')); } else chunks.push(chunk); });
        res.on('end', () => resolve({ html: Buffer.concat(chunks).toString('utf8'), url: url.href }));
        res.on('error', reject);
      });
      const timer = setTimeout(() => req.destroy(new Error('Tempo limite na verificação da fonte.')), Math.max(1, deadline-Date.now()));
      req.on('close', () => clearTimeout(timer)); req.on('error', reject); req.end();
    });
    if (!result.redirect) return { ...result, ...pageFacts(result.html) };
    next = new URL(result.redirect, url).href;
    // Every redirect is independently checked; no cookies or credentials are forwarded.
  }
  throw new Error('A fonte excedeu o limite de redirecionamentos.');
}
const decode = value => String(value || '').replace(/&#(x[0-9a-f]+|\d+);/gi, (_m,n) => {
  const point = n[0].toLowerCase() === 'x' ? parseInt(n.slice(1),16) : Number(n);
  return point > 0 && point <= 0x10ffff ? String.fromCodePoint(point) : '';
}).replace(/&amp;/g,'&').replace(/&nbsp;/g,' ').replace(/&quot;/g,'"').replace(/&#39;/g,"'");
function structuredGeo(html){
  const candidates=[];
  for(const match of html.matchAll(/<script\b[^>]*type\s*=\s*["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script\s*>/gi)){
    try{
      const root=JSON.parse(decode(match[1])),stack=Array.isArray(root)?[...root]:[root];
      while(stack.length){const node=stack.pop();if(!node||typeof node!=='object')continue;if(Array.isArray(node)){stack.push(...node);continue;}if(node['@graph'])stack.push(node['@graph']);if(node.geo)stack.push(node.geo);const lat=Number(node.latitude),lng=Number(node.longitude);if(Number.isFinite(lat)&&Number.isFinite(lng)&&Math.abs(lat)<=90&&Math.abs(lng)<=180)candidates.push({latitude:lat,longitude:lng});for(const value of Object.values(node))if(value&&typeof value==='object'&&value!==node.geo&&value!==node['@graph'])stack.push(value);}
    }catch{/* malformed structured data is ignored */}
  }
  if(candidates.length)return candidates[0];
  const lat=Number((html.match(/(?:itemprop|property)\s*=\s*["'](?:latitude|place:location:latitude)["'][^>]*content\s*=\s*["']([^"']+)/i)||[])[1]);
  const lng=Number((html.match(/(?:itemprop|property)\s*=\s*["'](?:longitude|place:location:longitude)["'][^>]*content\s*=\s*["']([^"']+)/i)||[])[1]);
  return Number.isFinite(lat)&&Number.isFinite(lng)&&Math.abs(lat)<=90&&Math.abs(lng)<=180?{latitude:lat,longitude:lng}:null;
}
function structuredBusinessName(html){
  for(const match of html.matchAll(/<script\b[^>]*type\s*=\s*["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script\s*>/gi)){
    try{
      const root=JSON.parse(decode(match[1])),stack=Array.isArray(root)?[...root]:[root];
      while(stack.length){
        const node=stack.pop();if(!node||typeof node!=='object')continue;
        if(Array.isArray(node)){stack.push(...node);continue;}
        if(node['@graph'])stack.push(node['@graph']);
        const types=(Array.isArray(node['@type'])?node['@type']:[node['@type']]).filter(Boolean).map(String);
        if(types.some(t=>/^(Organization|LocalBusiness|Store|ProfessionalService|FoodEstablishment)$/i.test(t))){
          const name=text(node.name || node.legalName,200);
          if(name.length>=3)return name;
        }
        for(const value of Object.values(node))if(value&&typeof value==='object'&&value!==node['@graph'])stack.push(value);
      }
    }catch{/* malformed structured data is ignored */}
  }
  return '';
}
export function pageFacts(html) {
  const geo=structuredGeo(html), businessName=structuredBusinessName(html);
  const clean = html.replace(/<(script|style|noscript|template)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, ' ');
  const visible = decode(clean.replace(/<[^>]*>/g,' ')).replace(/\s+/g,' ').trim().slice(0,100000);
  const title = decode((clean.match(/<title\b[^>]*>([\s\S]*?)<\/title>/i) || [])[1] || '').trim().slice(0,300);
  const phones = [...new Set([...(clean.matchAll(/href\s*=\s*["']tel:([^"']+)/gi))].map(m => decode(m[1])).concat(visible.match(/(?:\+?55\s*)?\(?[1-9]\d\)?[\s.-]+(?:9[\s.-]*)?[2-9]\d{3}[\s.-]?\d{4}/g) || []))].slice(0,15);
  const emails = [...new Set((decode(clean).match(/[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9.-]+\.[a-z]{2,}/gi) || []).map(e => e.toLowerCase()).filter(e => !/\.(png|jpe?g|webp|svg)$/i.test(e)))].slice(0,15);
  const taxIds = [...new Set((visible.match(/\b\d{2}\.?\d{3}\.?\d{3}\/?\d{4}-?\d{2}\b/g) || []).map(v => v.replace(/\D/g,'')))].slice(0,5);
  return { visible, title, businessName, phones, emails, taxIds, geo,
    viewport_observed: /<meta\b[^>]*name\s*=\s*["']viewport["']/i.test(clean),
    description_observed: /<meta\b[^>]*name\s*=\s*["']description["']/i.test(clean),
    gtm_observed: /googletagmanager\.com\/(?:gtm\.js|ns\.html)/i.test(html),
    meta_pixel_observed: /connect\.facebook\.net\/[^\s"']*fbevents\.js|facebook\.com\/tr\?/i.test(html),
    structured_data_observed: /<script\b[^>]*type\s*=\s*["']application\/ld\+json["']/i.test(html),
    contact_observed: /href\s*=\s*["'](?:tel:|mailto:|https?:\/\/(?:wa\.me|api\.whatsapp\.com))|<form\b/i.test(clean),
  };
}
export function nameSupported(name, content) {
  const n = normalizeText(name), c = ` ${normalizeText(content)} `;
  return n.length >= 5 && c.includes(` ${n} `);
}
export function validNumericCnpj(value) {
  if (!/^\d{14}$/.test(value) || /^(\d)\1+$/.test(value)) return false;
  for (const count of [12,13]) {
    let sum = 0, weight = count-7;
    for (let i = 0; i < count; i++) { sum += Number(value[i])*weight; weight = weight === 2 ? 9 : weight-1; }
    const digit = sum%11 < 2 ? 0 : 11-sum%11;
    if (digit !== Number(value[count])) return false;
  } return true;
}
export async function companyRegistry(taxId, fetchImpl = fetch) {
  const id = String(taxId || '').toUpperCase().replace(/[^0-9A-Z]/g,'');
  if (!/^[0-9A-Z]{12}\d{2}$/.test(id)) throw new Error('Formato de CNPJ não reconhecido.');
  const url = `https://brasilapi.com.br/api/cnpj/v1/${id}`;
  const response = await fetchImpl(url, { redirect: 'error', signal: AbortSignal.timeout(8000) });
  if (!response.ok) throw new Error(`Consulta cadastral indisponível (HTTP ${response.status}).`);
  const r = await response.json();
  // Deliberately exclude partners, CPF fragments, finances and other unnecessary personal data.
  return { url, tax_id: String(r.cnpj || ''), legal_name: text(r.razao_social,200), trade_name: text(r.nome_fantasia,200),
    city: text(r.municipio,160), state: text(r.uf,2), status_code: r.situacao_cadastral, status: text(r.descricao_situacao_cadastral,100),
    cnae: text(r.cnae_fiscal,20), activity: text(r.cnae_fiscal_descricao,300) };
}
export const auditFingerprint = p => createHash('sha256').update(JSON.stringify([p.name,p.source_url,p.website,p.tax_id,p.phone,p.email,p.city])).digest('hex');
export async function verifyProspect(prospect, { readPage = readPublicPage, registry = companyRegistry, mx = resolveMx, validateDomain=publicTarget } = {}) {
  const playbook=productPlaybook(prospect.product_codes);
  const report = { version: 1, fingerprint: auditFingerprint(prospect), checked_at: new Date().toISOString(), checks: [], evidence: [], suggestions: [], opportunities: [], product_signals:[], qualification_questions:playbook?.questions || [], playbook:playbook?{code:playbook.code,name:playbook.name}:null, ai: { status: 'not_requested' } };
  const evidence = (kind, url, value) => { const id = `e${report.evidence.length+1}`; report.evidence.push({ id, kind, url, value, checked_at: report.checked_at }); return id; };
  const check = (field,status,note,ids=[]) => report.checks.push({ field,status,note,evidence_ids:ids });
  const urls = [...new Set([prospect.source_url,prospect.website].filter(Boolean))];
  const pages = await Promise.all(urls.map(async url => {
    try { return { page: await readPage(url), original: url }; } catch (error) { return { error: text(error.message,300), original: url }; }
  }));
  let identity = false;
  for (const result of pages) {
    if (result.error) { check(result.original === prospect.source_url ? 'source' : 'website','unverified',result.error); continue; }
    const p = result.page, id = evidence('public_page',p.url,{ title:p.title, phones:p.phones, emails:p.emails, tax_ids:p.taxIds, gtm_observed:p.gtm_observed,meta_pixel_observed:p.meta_pixel_observed,structured_data_observed:p.structured_data_observed,company_name_observed:nameSupported(prospect.name,p.visible), excerpt:p.visible.slice(0,1500) });
    if(playbook){
      const normalized=normalizeText(p.visible);
      for(const [code,pattern] of playbook.signals){
        const alternatives=pattern.split('|').map(normalizeText).filter(Boolean);
        const matched=alternatives.find(term=>normalized.includes(term));
        if(matched && !report.product_signals.some(s=>s.code===code)) report.product_signals.push({code,label:matched,evidence_ids:[id]});
      }
    }
    const matched = nameSupported(prospect.name,p.visible); identity ||= matched;
    check(result.original === prospect.source_url ? 'source' : 'website',matched?'supported':'unverified',matched?'Nome da empresa observado na página consultada.':'Página acessível, mas o nome da empresa não foi corroborado no HTML recebido.',[id]);
    if (prospect.phone) check('phone',p.phones.some(n => canonicalPhone(n)===canonicalPhone(prospect.phone))?'supported':'unverified','Comparação com telefones publicados; não confirma WhatsApp nem titularidade da linha.',[id]);
    if (prospect.email) check('email_source',p.emails.includes(prospect.email.toLowerCase())?'supported':'unverified','Comparação com e-mails publicados na fonte.',[id]);
    for (const [field,values] of [['phone',p.phones],['email',p.emails],['tax_id',p.taxIds]]) if (!prospect[field]) for (const value of values) report.suggestions.push({ field,value,evidence_ids:[id],automatic:false });
    if (prospect.website && result.original === prospect.website && matched) {
      for (const [field,observed,label] of [['gtm',p.gtm_observed,'Google Tag Manager'],['meta_pixel',p.meta_pixel_observed,'Pixel Meta'],['structured_data',p.structured_data_observed,'Dados estruturados']]) check(field,observed?'supported':'unverified',observed?`${label}: referência observada no HTML; funcionamento e configuração exigem teste específico.`:`${label}: não observado no HTML recebido; pode carregar por consentimento ou JavaScript.`,[id]);
      if (!p.title || !p.description_observed) report.opportunities.push({ code:'seo',reason:'Título ou meta description não observado no HTML recebido; conferir SEO e renderização.',evidence_ids:[id] });
      if (!p.viewport_observed) report.opportunities.push({ code:'redesign',reason:'Meta viewport não observada no HTML recebido; avaliar apresentação em dispositivos móveis.',evidence_ids:[id] });
      if (!p.contact_observed) report.opportunities.push({ code:'automation',reason:'Formulário ou links diretos de contato não observados no HTML recebido; avaliar conversão.',evidence_ids:[id] });
    }
  }
  if (!prospect.website) check('website','not_provided','Site não informado. Isso não comprova ausência de site.');
  if (prospect.phone) check('phone_format',/^55[1-9]\d\d{8,9}$/.test(canonicalPhone(prospect.phone))?'supported':'unverified','Somente conferência de formato brasileiro; linha e WhatsApp não foram testados.');
  if (prospect.email) {
    const domain = String(prospect.email).split('@')[1];
    try { await validateDomain(`https://${domain}`); const records = await bounded(mx(domain)); const id = evidence('email_dns',`https://${domain}`,{ mx: records.map(r => r.exchange) }); check('email_dns',records.length?'supported':'unverified','Consulta DNS/MX; não confirma existência nem entrega à caixa postal.',[id]); }
    catch { check('email_dns','unverified','Não foi possível corroborar o domínio/MX; a caixa postal não foi testada.'); }
  }
  if (prospect.tax_id) {
    const taxId = String(prospect.tax_id).toUpperCase().replace(/[^0-9A-Z]/g,'');
    if (/^\d{14}$/.test(taxId) && !validNumericCnpj(taxId)) check('tax_id','conflict','Dígitos verificadores do CNPJ numérico não conferem.');
    else {
      try {
        const company = await registry(taxId), id = evidence('company_registry',company.url,company);
        const sameName = [company.legal_name,company.trade_name].filter(Boolean).some(n => nameSupported(prospect.name,n) || nameSupported(n,prospect.name));
        const active = Number(company.status_code)===2;
        check('tax_id',active?'supported':'conflict',`Cadastro consultado via BrasilAPI: ${company.status}. A situação cadastral não indica intenção de compra.`,[id]);
        if (active && sameName) identity = true;
        if (!sameName) check('registry_name','unverified','Nome cadastral e nome captado exigem conferência; podem representar razão social e nome fantasia distintos.',[id]);
      } catch (error) { check('tax_id','unverified',text(error.message,300)); }
    }
  }
  report.state = report.checks.some(c => c.status==='conflict') ? 'conflict' : identity ? 'verified' : 'unverified';
  report.identity_supported = identity;
  report.correlated_fields = report.checks.filter(c => c.status==='supported').length;
  report.limitations = ['Verificação baseada nas fontes acessíveis no momento da consulta.', 'Não mede intenção de compra, probabilidade de fechamento, validade de WhatsApp ou entrega de e-mail.'];
  return report;
}
