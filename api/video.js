// Video generation (paid, via fal.ai queue). POST starts a job, GET ?id= checks it.
import { sb, RANK, MODELS, authUser, effPlan, limited, clean, UUID } from '../lib/core.js';
const E = process.env;
const FAL = { Authorization: 'Key ' + E.FAL_KEY, 'Content-Type': 'application/json' };
const m = MODELS['Motion Short'];

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  const origin = E.ALLOWED_ORIGIN;
  if (origin && req.headers.origin && req.headers.origin !== origin) return res.status(403).json({ error: 'Forbidden' });
  const user = await authUser(req);
  if (!user) return res.status(401).json({ error: 'Please sign in again.' });

  if (req.method === 'GET') {
    const id = String(req.query.id || '');
    if (!UUID.test(id)) return res.status(400).json({ error: 'Bad id' });
    const { data: job } = await sb.from('jobs').select('*').eq('id', id).eq('user_id', user.id).single();
    if (!job) return res.status(404).json({ error: 'Not found' });
    if (job.status === 'done') return res.json({ status: 'done', url: job.result_url });
    if (job.status === 'failed') return res.json({ status: 'failed' });
    const fail = async () => { await sb.rpc('fail_job', { jid: id }); return res.json({ status: 'failed' }); };
    if (Date.now() - new Date(job.created_at) > 20 * 60 * 1000) return fail();
    try {
      const s = await (await fetch(job.status_url, { headers: FAL, signal: AbortSignal.timeout(15000) })).json();
      if (s.status === 'COMPLETED') {
        const r = await fetch(job.response_url, { headers: FAL, signal: AbortSignal.timeout(15000) });
        const url = r.ok ? (await r.json()).video?.url : null;
        if (!url || !/^https:\/\//.test(url)) return fail();
        await sb.from('jobs').update({ status: 'done', result_url: url }).eq('id', id).eq('status', 'pending');
        return res.json({ status: 'done', url });
      }
      if (s.status === 'FAILED' || s.error) return fail();
    } catch (e) { console.error('video status:', e.message); }
    return res.json({ status: 'pending' });
  }

  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
  if (limited(user.id + 'v', 3)) return res.status(429).json({ error: 'Too many video requests. Wait a minute.' });
  const prompt = clean(req.body?.prompt, 1000).trim();
  if (!prompt || !m.m) return res.status(400).json({ error: m.m ? 'Describe your video.' : 'Video is not set up yet. No credits were used.' });

  const { data: prof } = await sb.from('profiles').select('plan,renew_at').eq('id', user.id).single();
  if (!prof || RANK[effPlan(prof)] < RANK[m.plan]) return res.status(403).json({ error: `Video needs the ${m.plan} plan.` });
  const { count } = await sb.from('jobs').select('id', { count: 'exact', head: true }).eq('user_id', user.id).eq('status', 'pending');
  if (count >= 2) return res.status(429).json({ error: 'You already have 2 videos in progress.' });

  const { error: spendErr } = await sb.rpc('spend_credits', { uid: user.id, cost: m.cost, note: 'Motion Short · video' });
  if (spendErr) {
    const low = String(spendErr.message).includes('insufficient_credits');
    return res.status(low ? 402 : 500).json({ error: low ? 'Not enough credits.' : 'Something went wrong.' });
  }
  try {
    const r = await fetch('https://queue.fal.run/' + m.m, { method: 'POST', headers: FAL, body: JSON.stringify({ prompt }), signal: AbortSignal.timeout(20000) });
    const j = await r.json();
    if (!r.ok || !j.status_url || !j.response_url) throw new Error('fal submit ' + r.status);
    const { data: job } = await sb.from('jobs').insert({ user_id: user.id, cost: m.cost, status_url: j.status_url, response_url: j.response_url }).select('id').single();
    return res.json({ id: job.id });
  } catch (e) {
    console.error('video submit:', e.message);
    await sb.rpc('refund_credits', { uid: user.id, amount: m.cost });
    return res.status(502).json({ error: 'Video service is busy. Credits refunded.' });
  }
}
