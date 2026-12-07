// Shared server code. Runs only on the server (Vercel). Secrets come from Environment Variables.
import { createClient } from '@supabase/supabase-js';
const E = process.env;

export const sb = createClient(E.SUPABASE_URL, E.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
export const RANK = { Basic: 0, Pro: 1, Premium: 2, Ultimate: 3 };
export const PRICE_INR = { Pro: +E.PRICE_PRO_INR || 499, Premium: +E.PRICE_PREMIUM_INR || 849, Ultimate: +E.PRICE_ULTIMATE_INR || 1699 };

// The SERVER decides cost, plan access and the real model. Credit prices are set ABOVE the real API cost.
// Chat = Gemini free tier. Code, image and video = paid providers.
export const MODELS = {
  'Nova Lite':    { type: 'chat',  cost: 1,    plan: 'Basic',   p: 'gemini', m: E.GEMINI_MODEL_FAST },
  'Nova Smart':   { type: 'chat',  cost: 4,    plan: 'Pro',     p: 'gemini', m: E.GEMINI_MODEL_SMART },
  'Nova Genius':  { type: 'chat',  cost: 10,   plan: 'Premium', p: 'gemini', m: E.GEMINI_MODEL_GENIUS },
  'Forge Helper': { type: 'code',  cost: 3,    plan: 'Basic',   p: 'code',   m: E.CODE_MODEL_FAST },
  'Forge Pro':    { type: 'code',  cost: 8,    plan: 'Pro',     p: 'code',   m: E.CODE_MODEL_PRO },
  'Pixel Fast':   { type: 'image', cost: 50,   plan: 'Pro',     p: 'fal',    m: E.FAL_IMAGE_FAST },
  'Pixel HD':     { type: 'image', cost: 150,  plan: 'Premium', p: 'fal',    m: E.FAL_IMAGE_HD },
  'Motion Short': { type: 'video', cost: 2000, plan: 'Premium', p: 'fal',    m: E.FAL_VIDEO },
};

export const clean = (v, n) => String(v ?? '').slice(0, n);
export const UUID = /^[0-9a-f-]{36}$/i;

export async function authUser(req) {
  const t = (req.headers.authorization || '').replace(/^Bearer\s+/i, '');
  if (!t) return null;
  const { data, error } = await sb.auth.getUser(t);
  return error ? null : data.user;
}
export const isAdmin = (u) =>
  !!u?.email_confirmed_at &&
  (E.ADMIN_EMAILS || '').toLowerCase().split(',').map((s) => s.trim()).filter(Boolean).includes((u.email || '').toLowerCase());

// A paid plan lasts 30 days. After that the user is Basic again until they pay again.
export const effPlan = (p) => (p.plan !== 'Basic' && new Date(p.renew_at) <= new Date() ? 'Basic' : p.plan);

export async function notify(text) { // optional phone push through a Telegram bot
  if (!E.TELEGRAM_BOT_TOKEN || !E.TELEGRAM_CHAT_ID) return;
  try {
    await fetch(`https://api.telegram.org/bot${E.TELEGRAM_BOT_TOKEN}/sendMessage`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ chat_id: E.TELEGRAM_CHAT_ID, text }),
    });
  } catch { /* never block the user because a notification failed */ }
}

const hits = new Map(); // best-effort per-instance rate limit
export function limited(key, n = 12, ms = 60000) {
  const now = Date.now();
  const l = (hits.get(key) || []).filter((t) => now - t < ms);
  l.push(now); hits.set(key, l);
  return l.length > n;
}
