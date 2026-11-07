import { sourceSearch } from '../server/lead-hunter/intelligence.mjs';

export default async function handler(req, res) {
  if (req.method !== 'GET') return res.status(405).json({ ok:false });
  try {
    const result = await sourceSearch({
      provider: 'gateway',
      key: '',
      gatewayKey: '',
      model: 'openai/gpt-5.4-nano',
      product: { code:'atr-sites', name:'Sites & Landing Pages' },
      niche: 'assistência técnica',
      region: 'São Paulo',
      limit: 3,
    });
    return res.status(200).json({
      ok: true,
      provider: result.provider,
      rows: result.rows?.length || 0,
      sources: result.sources?.length || 0,
      sample: (result.rows || []).slice(0,2).map(x=>({name:x.name,website:x.website,source_url:x.source_url}))
    });
  } catch (error) {
    return res.status(502).json({
      ok:false,
      status:error?.statusCode || error?.status || null,
      error:String(error?.message || error).slice(0,500)
    });
  }
}
