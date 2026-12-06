-- Run AFTER supabase.sql. SQL Editor -> New query -> paste -> Run.
-- Adds: user IDs, payment requests, admin actions, video jobs, plan expiry.

alter table public.profiles add column if not exists short_id text unique
  default ('U' || upper(substr(md5(random()::text || clock_timestamp()::text), 1, 6)));
alter table public.profiles add column if not exists email text;
alter table public.profiles add column if not exists unlock_at timestamptz;
update public.profiles p set email = lower(u.email) from auth.users u where u.id = p.id and p.email is null;

create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, name, email)
  values (new.id, left(coalesce(nullif(new.raw_user_meta_data->>'name',''), nullif(new.raw_user_meta_data->>'full_name',''), 'User'), 60), lower(new.email));
  return new;
end $$;

create table public.purchase_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  plan text not null check (plan in ('Pro','Premium','Ultimate')),
  amount int not null,
  utr text not null unique check (utr ~ '^[0-9]{12}$'),        -- same payment can never be used twice
  payer text,
  status text not null default 'pending' check (status in ('pending','approved','rejected')),
  created_at timestamptz not null default now(),
  decided_at timestamptz,
  decided_by text
);
create table public.admin_log (id bigserial primary key, admin text, action text, detail text, created_at timestamptz not null default now());
create table public.jobs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users on delete cascade,
  status text not null default 'pending' check (status in ('pending','done','failed')),
  cost int not null, status_url text, response_url text, result_url text,
  created_at timestamptz not null default now()
);

alter table public.purchase_requests enable row level security;
alter table public.admin_log enable row level security;
alter table public.jobs enable row level security;
revoke all on public.purchase_requests, public.admin_log, public.jobs from anon, authenticated;
grant select on public.purchase_requests to authenticated;
create policy "own requests" on public.purchase_requests for select to authenticated using (user_id = auth.uid());

-- Paid plans last 30 days, then the user is Basic again until they pay again.
create or replace function public.spend_credits(uid uuid, cost int, note text) returns int
language plpgsql security definer set search_path = public as $$
declare p public.profiles%rowtype; from_plan int;
begin
  if cost <= 0 or cost > 5000 then raise exception 'bad_cost'; end if;
  select * into p from public.profiles where id = uid for update;
  if not found then raise exception 'no_profile'; end if;
  if now() >= p.renew_at then
    p.plan := 'Basic'; p.credits := 100; p.renew_at := now() + interval '30 days';
  end if;
  if p.credits + p.topup < cost then raise exception 'insufficient_credits'; end if;
  from_plan := least(p.credits, cost);
  update public.profiles set plan = p.plan, credits = p.credits - from_plan,
         topup = p.topup - (cost - from_plan), renew_at = p.renew_at where id = uid;
  insert into public.credit_log (user_id, note, amount) values (uid, note, -cost);
  return (p.credits - from_plan) + (p.topup - (cost - from_plan));
end $$;

create or replace function public.set_plan_internal(uid uuid, p text, note text) returns void
language plpgsql security definer set search_path = public as $$
declare c int := case p when 'Basic' then 100 when 'Pro' then 3000 when 'Premium' then 9000 when 'Ultimate' then 25000 end;
begin
  if c is null then raise exception 'bad_plan'; end if;
  update public.profiles set plan = p, credits = c, renew_at = now() + interval '30 days',
         unlock_at = now() + interval '60 seconds' where id = uid;    -- user screen shows a 60 second countdown
  insert into public.credit_log (user_id, note, amount) values (uid, note, c);
end $$;

create function public.approve_purchase(rid uuid, adm text) returns text
language plpgsql security definer set search_path = public as $$
declare r public.purchase_requests%rowtype;
begin
  select * into r from public.purchase_requests where id = rid for update;
  if not found then raise exception 'not_found'; end if;
  if r.status <> 'pending' then raise exception 'already_decided'; end if;
  perform public.set_plan_internal(r.user_id, r.plan, 'Plan purchased: ' || r.plan);
  update public.purchase_requests set status = 'approved', decided_at = now(), decided_by = adm where id = rid;
  insert into public.admin_log (admin, action, detail) values (adm, 'approve', r.plan || ' utr ' || r.utr || ' user ' || r.user_id);
  return r.plan;
end $$;

create function public.reject_purchase(rid uuid, adm text) returns void
language plpgsql security definer set search_path = public as $$
begin
  update public.purchase_requests set status = 'rejected', decided_at = now(), decided_by = adm where id = rid and status = 'pending';
  if not found then raise exception 'already_decided'; end if;
  insert into public.admin_log (admin, action, detail) values (adm, 'reject', rid::text);
end $$;

create function public.grant_plan(uid uuid, p text, adm text) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform public.set_plan_internal(uid, p, 'Plan given by admin: ' || p);
  insert into public.admin_log (admin, action, detail) values (adm, 'grant', p || ' user ' || uid);
end $$;

-- Failed video: mark failed once and refund once (safe to call many times)
create function public.fail_job(jid uuid) returns void
language plpgsql security definer set search_path = public as $$
declare j public.jobs%rowtype;
begin
  update public.jobs set status = 'failed' where id = jid and status = 'pending' returning * into j;
  if found then
    update public.profiles set credits = credits + j.cost where id = j.user_id;
    insert into public.credit_log (user_id, note, amount) values (j.user_id, 'Refund (video failed)', j.cost);
  end if;
end $$;

revoke all on function public.set_plan_internal(uuid,text,text), public.approve_purchase(uuid,text), public.reject_purchase(uuid,text),
  public.grant_plan(uuid,text,text), public.fail_job(uuid), public.spend_credits(uuid,int,text) from public, anon, authenticated;
grant execute on function public.approve_purchase(uuid,text), public.reject_purchase(uuid,text), public.grant_plan(uuid,text,text),
  public.fail_job(uuid), public.spend_credits(uuid,int,text) to service_role;
