// Manual UPI payments. GET = public payment info. POST = user says "I paid" with the 12 digit UTR.
import { sb, PRICE_INR, authUser, limited, notify, clean } from '../lib/core.js';
const E = process.env;

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method === 'GET') return res.json({ upi: E.UPI_ID || '', name: E.UPI_NAME || 'MultiAI', prices: PRICE_INR });
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  const user = await authUser(req);
  if (!user) return res.status(401).json({ error: 'Please sign in again.' });
  if (limited(user.id + 'p', 5)) return res.status(429).json({ error: 'Too many attempts. Wait a minute.' });

  const b = req.body || {};
  const plan = String(b.plan);
  const utr = String(b.utr || '').trim();
  if (!PRICE_INR[plan]) return res.status(400).json({ error: 'Invalid plan.' });
  if (!/^\d{12}$/.test(utr)) return res.status(400).json({ error: 'UTR must be exactly 12 digits.' });

  const { count } = await sb.from('purchase_requests').select('id', { count: 'exact', head: true }).eq('user_id', user.id).eq('status', 'pending');
  if (count >= 3) return res.status(429).json({ error: 'You already have pending requests. Please wait for the admin.' });

  const { error } = await sb.from('purchase_requests').insert({ user_id: user.id, plan, amount: PRICE_INR[plan], utr, payer: clean(b.payer, 60) });
  if (error) {
    if (error.code === '23505') return res.status(409).json({ error: 'This UTR was already submitted.' });
    console.error('pay insert:', error.message);
    return res.status(500).json({ error: 'Could not save your request.' });
  }
  const { data: p } = await sb.from('profiles').select('name,short_id').eq('id', user.id).single();
  await notify(`New payment request\n${p?.name} (${p?.short_id})\nPlan: ${plan}  ₹${PRICE_INR[plan]}\nUTR: ${utr}\nCheck your GPay first, then approve in the admin panel.`);
  return res.json({ ok: true });
}
