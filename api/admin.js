// Admin only. Every action re-checks the admin email on the server. The browser cannot fake this.
import { sb, authUser, isAdmin, clean, UUID } from '../lib/core.js';
const PLANS = ['Basic', 'Pro', 'Premium', 'Ultimate'];

async function findUser(q) {
  q = clean(q, 80).trim();
  if (!q) return null;
  const col = q.includes('@') ? 'email' : 'short_id';
  const { data } = await sb.from('profiles').select('id,name,short_id,email,plan,credits,topup,renew_at').eq(col, col === 'email' ? q.toLowerCase() : q.toUpperCase()).maybeSingle();
  return data;
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
  const user = await authUser(req);
  if (!user || !isAdmin(user)) return res.status(403).json({ error: 'Not allowed.' });
  const b = req.body || {};
  const who = user.email;

  try {
    if (b.action === 'list') {
      const { data, error } = await sb.from('purchase_requests')
        .select('id,plan,amount,utr,payer,status,created_at,decided_at,profiles(name,short_id,email,plan)')
        .order('created_at', { ascending: false }).limit(60);
      if (error) throw error;
      return res.json({ requests: data });
    }
    if (b.action === 'approve' || b.action === 'reject') {
      if (!UUID.test(String(b.id))) return res.status(400).json({ error: 'Bad id' });
      const { error } = await sb.rpc(b.action === 'approve' ? 'approve_purchase' : 'reject_purchase', { rid: b.id, adm: who });
      if (error) return res.status(409).json({ error: error.message.includes('already') ? 'Already decided.' : 'Could not update.' });
      return res.json({ ok: true });
    }
    if (b.action === 'lookup') {
      const p = await findUser(b.q);
      return p ? res.json({ user: p }) : res.status(404).json({ error: 'No user with that ID or email.' });
    }
    if (b.action === 'grant') {
      if (!PLANS.includes(b.plan)) return res.status(400).json({ error: 'Bad plan' });
      const p = await findUser(b.q);
      if (!p) return res.status(404).json({ error: 'No user with that ID or email.' });
      const { error } = await sb.rpc('grant_plan', { uid: p.id, p: b.plan, adm: who });
      if (error) throw error;
      return res.json({ ok: true, user: p.name, plan: b.plan });
    }
    return res.status(400).json({ error: 'Unknown action' });
  } catch (e) {
    console.error('admin:', e.message);
    return res.status(500).json({ error: 'Server error.' });
  }
}
