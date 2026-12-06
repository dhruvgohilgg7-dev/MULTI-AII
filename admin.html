<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow">
<title>MultiAI Admin</title>
<script src="https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/dist/umd/supabase.js"></script>
<script src="config.js"></script>
<style>
:root{--bg:#07061a;--card:#120f33;--line:#2b2563;--tx:#f2f0ff;--mu:#9d98c9;--b:#22d3ee;--ok:#22c55e;--bad:#fb7185}
*{box-sizing:border-box;margin:0}body{font-family:system-ui,sans-serif;background:var(--bg);color:var(--tx);padding:18px;max-width:760px;margin:auto}
button,input,select{font:inherit;color:inherit}h1{font-size:22px}h2{font-size:16px;margin:22px 0 10px}
.card{background:var(--card);border:1px solid var(--line);border-radius:14px;padding:14px;margin-bottom:10px}
.in{width:100%;padding:11px;background:#151146;border:1px solid var(--line);border-radius:10px;margin-top:8px}
.btn{padding:10px 16px;border-radius:10px;border:0;background:linear-gradient(90deg,#7c3aed,#3b82f6);color:#fff;font-weight:600;cursor:pointer;margin:8px 8px 0 0}
.btn.o{background:none;border:1px solid var(--line)}.btn:disabled{opacity:.35;cursor:not-allowed}
.mu{color:var(--mu);font-size:13px}.big{font-size:20px;font-weight:700;margin:6px 0}.tag{font-size:12px;padding:2px 9px;border-radius:99px;border:1px solid var(--line)}
.ok{color:var(--ok)}.bad{color:var(--bad)}label{display:flex;gap:8px;align-items:flex-start;margin-top:10px;font-size:14px}
[hidden]{display:none!important}
</style>
</head>
<body>
<div id="login" hidden>
  <h1>MultiAI Admin</h1><p class="mu">Sign in with your admin account.</p>
  <button class="btn" onclick="google()">Continue with Google</button>
  <input class="in" id="em" type="email" placeholder="Admin email"><input class="in" id="pw" type="password" placeholder="Password">
  <button class="btn" onclick="signin()">Sign in</button><p class="bad" id="lerr"></p>
</div>

<div id="panel" hidden>
  <div style="display:flex;justify-content:space-between;align-items:center"><h1>MultiAI Admin <span class="tag" id="cnt">0 pending</span></h1><button class="btn o" onclick="out()">Sign out</button></div>
  <p class="mu" id="stat">Checking for new payment requests every 8 seconds. Keep this tab open.</p>
  <button class="btn o" id="nb" onclick="askNotif()">Turn on phone / browser alerts</button>

  <h2>Pending payment requests</h2><div id="pend"></div>

  <h2>Give a plan directly</h2>
  <div class="card">
    <input class="in" id="q" placeholder="User ID (like U1A2B3C) or email">
    <button class="btn o" onclick="find()">Find user</button><span class="mu" id="found"></span>
    <select class="in" id="gp"><option>Pro</option><option>Premium</option><option>Ultimate</option><option>Basic</option></select>
    <button class="btn" onclick="grant()">Give plan</button>
  </div>

  <h2>Recent decisions</h2><div id="hist"></div>
</div>

<script>
const C=window.MULTIAI_CFG||{};
const sb=(C.SUPA_URL&&C.SUPA_KEY)?window.supabase.createClient(C.SUPA_URL,C.SUPA_KEY):null;
const $=id=>document.getElementById(id);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let SEEN=null,found=null;

async function api(body){
  const s=(await sb.auth.getSession()).data.session;if(!s)throw new Error('Signed out');
  const r=await fetch('/api/admin',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+s.access_token},body:JSON.stringify(body)});
  const j=await r.json().catch(()=>({}));if(!r.ok)throw new Error(j.error||'Error');return j}

async function init(){
  if(!sb){$('login').hidden=false;$('lerr').textContent='Fill config.js first.';return}
  const s=(await sb.auth.getSession()).data.session;
  if(!s){$('login').hidden=false;return}
  try{await refresh();$('login').hidden=true;$('panel').hidden=false;setInterval(()=>refresh().catch(()=>{}),8000)}
  catch(e){$('login').hidden=false;$('lerr').textContent='This account is not an admin.';}
}
async function google(){await sb.auth.signInWithOAuth({provider:'google',options:{redirectTo:location.origin+location.pathname}})}
async function signin(){const{error}=await sb.auth.signInWithPassword({email:$('em').value.trim(),password:$('pw').value});if(error)$('lerr').textContent='Wrong email or password.';else init()}
async function out(){await sb.auth.signOut();location.reload()}

function beep(){try{const a=new AudioContext(),o=a.createOscillator(),g=a.createGain();o.connect(g);g.connect(a.destination);o.frequency.value=880;g.gain.value=.2;o.start();o.stop(a.currentTime+.4)}catch(e){}}
function askNotif(){if('Notification' in window)Notification.requestPermission().then(p=>{$('nb').textContent=p==='granted'?'Alerts are on':'Alerts blocked in browser settings'})}

async function refresh(){
  const {requests}=await api({action:'list'});
  const pend=requests.filter(r=>r.status==='pending');
  $('cnt').textContent=pend.length+' pending';
  const ids=new Set(pend.map(r=>r.id));
  if(SEEN){const fresh=pend.filter(r=>!SEEN.has(r.id));
    if(fresh.length){beep();document.title='('+pend.length+') New payment! MultiAI Admin';
      if('Notification' in window&&Notification.permission==='granted')new Notification('New payment request',{body:fresh.map(r=>(r.profiles?.name||'User')+' wants '+r.plan).join(', ')})}}
  else if(pend.length)document.title='('+pend.length+') MultiAI Admin';
  SEEN=ids;
  $('pend').innerHTML=pend.length?pend.map(r=>{const p=r.profiles||{};return `<div class="card">
    <b>${esc(p.name)}</b> <span class="mu">ID ${esc(p.short_id)} · ${esc(p.email)} · now ${esc(p.plan)}</span>
    <div class="big">${esc(r.plan)} · ₹${esc(r.amount)}</div>
    <div class="mu">UTR <b style="color:#fff">${esc(r.utr)}</b> · GPay name: ${esc(r.payer||'-')} · ${new Date(r.created_at).toLocaleString()}</div>
    <label><input type="checkbox" onchange="this.closest('.card').querySelector('.ap').disabled=!this.checked"> I opened my own GPay / bank app and saw ₹${esc(r.amount)} received with UTR ${esc(r.utr)}</label>
    <button class="btn ap" disabled onclick="decide('${esc(r.id)}','approve')">Approve and unlock</button>
    <button class="btn o" onclick="decide('${esc(r.id)}','reject')">Reject (not paid)</button></div>`}).join(''):'<p class="mu">No pending requests.</p>';
  $('hist').innerHTML=requests.filter(r=>r.status!=='pending').slice(0,15).map(r=>`<div class="card mu">${esc(r.profiles?.name)} (${esc(r.profiles?.short_id)}) · ${esc(r.plan)} ₹${esc(r.amount)} · <span class="${r.status==='approved'?'ok':'bad'}">${esc(r.status)}</span> · ${new Date(r.decided_at).toLocaleString()}</div>`).join('')||'<p class="mu">Nothing yet.</p>';
}
async function decide(id,a){
  if(a==='reject'&&!confirm('Reject this request? Use this only if you did NOT receive the money.'))return;
  try{await api({action:a,id});await refresh()}catch(e){alert(e.message)}}
async function find(){found=null;$('found').textContent='';
  try{const {user}=await api({action:'lookup',q:$('q').value});found=user;$('found').textContent=` ${user.name} · ${user.short_id} · plan ${user.plan}`}catch(e){$('found').textContent=' '+e.message}}
async function grant(){
  if(!found)return alert('Press "Find user" first so you can see who you are giving the plan to.');
  const p=$('gp').value;
  if(!confirm(`Give ${p} plan to ${found.name} (${found.short_id})?`))return;
  try{await api({action:'grant',q:found.short_id,plan:p});alert('Done. Their screen shows the 60 second countdown now.');await refresh()}catch(e){alert(e.message)}}
init();
</script>
</body>
</html>
