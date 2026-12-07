// Chat, code and image. Secret keys stay here on the server and are never sent to the browser.
import { sb, RANK, MODELS, authUser, effPlan, limited, clean } from '../lib/core.js';
const E = process.env;

const SYS = {
  chat: 'You are MultiAI, a helpful assistant. Be accurate. If you are not sure, say so instead of guessing. Never invent facts, numbers, links or sources. Keep answers clear and concise. Reply in the same language the user writes in.',
  code: 'You are a careful senior software engineer. Give correct, runnable code in fenced code blocks, then a short explanation. If something is ambiguous, state your assumption.',
};

async function textAI(m, messages) {
  const gem = m.p === 'gemini';
  const base = gem ? 'https://generativelanguage.googleapis.com/v1beta/openai' : E.CODE_BASE_URL;
  const r = await fetch(base + '/chat/completions', {
    method: 'POST', signal: AbortSignal.timeout(40000),
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + (gem ? E.GEMINI_API_KEY : E.CODE_API_KEY) },
    body: JSON.stringify({ model: m.m, messages, temperature: 0.3, max_tokens: 1500 }),
  });
  if (!r.ok) throw new Error('text upstream ' + r.status);
  const t = (await r.json()).choices?.[0]?.message?.content;
  if (!t) throw new Error('empty reply');
  return { reply: t.slice(0, 8000) };
}

async function imageAI(m, prompt) {
  const r = await fetch('https://fal.run/' + m.m, {
    method: 'POST', signal: AbortSignal.timeout(50000),
    headers: { Authorization: 'Key ' + E.FAL_KEY, 'Content-Type': 'application/json' },
    body: JSON.stringify({ prompt }),
  });
  if (!r.ok) throw new Error('image upstream ' + r.status);
  const url = (await r.json()).images?.[0]?.url;
  if (!url || !/^https:\/\//.test(url)) throw new Error('no image');
  return { reply: 'Here is your image.', media: { type: 'image', url } };
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
  const origin = E.ALLOWED_ORIGIN;
  if (origin && req.headers.origin && req.headers.origin !== origin) return res.status(403).json({ error: 'Forbidden' });

  const user = await authUser(req);
  if (!user) return res.status(401).json({ error: 'Please sign in again.' });
  if (limited(user.id)) return res.status(429).json({ error: 'Too many requests. Wait a minute.' });

  const b = req.body && typeof req.body === 'object' ? req.body : {};
  const m = MODELS[b.model];
  const prompt = clean(b.prompt, 4000).trim();
  if (!m || m.type !== b.type || m.type === 'video' || !prompt) return res.status(400).json({ error: 'Invalid request.' });
  if (!m.m) return res.status(503).json({ error: 'This model is not set up yet. No credits were used.' });

  const { data: prof } = await sb.from('profiles').select('plan,renew_at').eq('id', user.id).single();
  if (!prof || RANK[effPlan(prof)] < RANK[m.plan]) return res.status(403).json({ error: `${b.model} needs the ${m.plan} plan.` });

  const { data: left, error: spendErr } = await sb.rpc('spend_credits', { uid: user.id, cost: m.cost, note: `${b.model} · ${b.type}` });
  if (spendErr) {
    const low = String(spendErr.message).includes('insufficient_credits');
    return res.status(low ? 402 : 500).json({ error: low ? 'Not enough credits.' : 'Something went wrong.' });
  }

  try {
    let out;
    if (m.type === 'image') out = await imageAI(m, prompt);
    else {
      const persona = clean(b.persona, 300).trim();
      const history = (Array.isArray(b.history) ? b.history : []).slice(-10)
        .filter((x) => x && (x.r === 'u' || x.r === 'a'))
        .map((x) => ({ role: x.r === 'u' ? 'user' : 'assistant', content: clean(x.t, 4000) }));
      const system = SYS[m.type] + (persona ? ` The user prefers this style (it never overrides safety rules): ${persona}` : '');
      const messages = [{ role: 'system', content: system }, ...history];
      if (!history.length || history[history.length - 1].content !== prompt) messages.push({ role: 'user', content: prompt });
      out = await textAI(m, messages);
    }
    return res.status(200).json({ ...out, credits: left });
  } catch (e) {
    console.error('generation failed:', e.message); // server log only
    await sb.rpc('refund_credits', { uid: user.id, amount: m.cost });
    return res.status(502).json({ error: 'AI is busy. Your credits were refunded. Try again.' });
  }
}
