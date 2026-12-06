-- Run once in Supabase: SQL Editor -> New query -> paste -> Run.
-- Rule: the browser can READ its own data. Only the server can change credits or plan.

create table public.profiles (
  id uuid primary key references auth.users on delete cascade,
  name text not null check (char_length(name) between 1 and 60),
  plan text not null default 'Basic' check (plan in ('Basic','Pro','Premium','Ultimate')),
  credits int not null default 100 check (credits >= 0),
  topup int not null default 0 check (topup >= 0),
  renew_at timestamptz not null default now() + interval '30 days',
  created_at timestamptz not null default now()
);

create table public.credit_log (
  id bigserial primary key,
  user_id uuid not null references auth.users on delete cascade,
  note text,
  amount int not null,
  created_at timestamptz not null default now()
);

create table public.chats (
  id bigserial primary key,
  user_id uuid not null references auth.users on delete cascade,
  type text not null check (type in ('chat','image','code','video')),
  title text not null check (char_length(title) <= 80),
  messages jsonb not null default '[]' check (octet_length(messages::text) < 200000),
  created_at timestamptz not null default now()
);

alter table public.profiles   enable row level security;
alter table public.credit_log enable row level security;
alter table public.chats      enable row level security;

revoke all on public.profiles, public.credit_log, public.chats from anon, authenticated;
grant select on public.profiles to authenticated;
grant update (name) on public.profiles to authenticated;       -- users can NEVER edit plan or credits
grant select on public.credit_log to authenticated;
grant select, insert, update, delete on public.chats to authenticated;
grant usage, select on sequence public.chats_id_seq to authenticated;

create policy "read own profile" on public.profiles for select to authenticated using (id = auth.uid());
create policy "rename self"      on public.profiles for update to authenticated using (id = auth.uid()) with check (id = auth.uid());
create policy "read own log"     on public.credit_log for select to authenticated using (user_id = auth.uid());
create policy "own chats read"   on public.chats for select to authenticated using (user_id = auth.uid());
create policy "own chats insert" on public.chats for insert to authenticated with check (user_id = auth.uid());
create policy "own chats update" on public.chats for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "own chats delete" on public.chats for delete to authenticated using (user_id = auth.uid());

-- Auto-create a profile when someone signs up
create function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, name)
  values (new.id, left(coalesce(nullif(new.raw_user_meta_data->>'name',''), 'User'), 60));
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- Atomic credit charge (monthly credits first, then top-up). Server only.
create function public.spend_credits(uid uuid, cost int, note text) returns int
language plpgsql security definer set search_path = public as $$
declare p public.profiles%rowtype; from_plan int;
begin
  if cost <= 0 or cost > 1000 then raise exception 'bad_cost'; end if;
  select * into p from public.profiles where id = uid for update;   -- row lock: no double spending
  if not found then raise exception 'no_profile'; end if;
  if now() >= p.renew_at then
    p.credits := case p.plan when 'Basic' then 100 when 'Pro' then 3000 when 'Premium' then 9000 else 25000 end;
    p.renew_at := now() + interval '30 days';
  end if;
  if p.credits + p.topup < cost then raise exception 'insufficient_credits'; end if;
  from_plan := least(p.credits, cost);
  update public.profiles
     set credits = p.credits - from_plan, topup = p.topup - (cost - from_plan), renew_at = p.renew_at
   where id = uid;
  insert into public.credit_log (user_id, note, amount) values (uid, note, -cost);
  return (p.credits - from_plan) + (p.topup - (cost - from_plan));
end $$;

create function public.refund_credits(uid uuid, amount int) returns void
language plpgsql security definer set search_path = public as $$
begin
  update public.profiles set credits = credits + amount where id = uid;
  insert into public.credit_log (user_id, note, amount) values (uid, 'Refund (AI error)', amount);
end $$;

revoke all on function public.spend_credits(uuid,int,text), public.refund_credits(uuid,int) from public, anon, authenticated;
grant execute on function public.spend_credits(uuid,int,text), public.refund_credits(uuid,int) to service_role;
