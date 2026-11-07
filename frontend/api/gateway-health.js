import { generateText } from 'ai';

export default async function handler(req, res) {
  if (req.method !== 'GET') return res.status(405).json({ ok:false });
  try {
    const result = await generateText({
      model: 'openai/gpt-5.4-nano',
      prompt: 'Responda apenas OK.',
      maxOutputTokens: 8,
    });
    const text = String(result.text || '').trim();
    return res.status(200).json({ ok: text.length > 0, text: text.slice(0,16), model: 'openai/gpt-5.4-nano' });
  } catch (error) {
    return res.status(502).json({ ok:false, error: String(error?.message || error).slice(0,300) });
  }
}
