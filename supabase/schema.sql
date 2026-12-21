-- Xmas Friend Finder: run this once in Supabase -> SQL Editor -> New query -> Run

create extension if not exists pgcrypto;

create table if not exists participants (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  department text not null,
  mobile text not null default '',
  email text not null unique,
  created_at timestamptz not null default now()
);

create table if not exists assignments (
  id uuid primary key default gen_random_uuid(),
  giver_id uuid not null unique references participants(id) on delete cascade,
  receiver_id uuid not null unique references participants(id) on delete cascade,
  revealed_at timestamptz,
  created_at timestamptz not null default now(),
  constraint no_self check (giver_id <> receiver_id)
);

create table if not exists settings (
  key text primary key,
  value text not null
);

-- Lock everything down: only the server (service-role key) can read or write.
alter table participants enable row level security;
alter table assignments enable row level security;
alter table settings enable row level security;

-- Replace all participants in one transaction (clears assignments too).
create or replace function replace_participants(rows jsonb)
returns void language plpgsql security definer as $$
begin
  delete from assignments where true;
  delete from participants where true;
  insert into participants (name, department, mobile, email)
  select r->>'name', r->>'department', coalesce(r->>'mobile', ''), lower(trim(r->>'email'))
  from jsonb_array_elements(rows) r;
end $$;

-- Replace all assignments in one transaction.
create or replace function replace_assignments(rows jsonb)
returns void language plpgsql security definer as $$
begin
  delete from assignments where true;
  insert into assignments (giver_id, receiver_id)
  select (r->>'giver_id')::uuid, (r->>'receiver_id')::uuid
  from jsonb_array_elements(rows) r;
end $$;

-- Swap receivers between two givers in one transaction (used by "Reassign").
create or replace function swap_assignments(g1 uuid, r1 uuid, g2 uuid, r2 uuid)
returns void language plpgsql security definer as $$
begin
  delete from assignments where giver_id in (g1, g2);
  insert into assignments (giver_id, receiver_id) values (g1, r1), (g2, r2);
end $$;

revoke all on function replace_participants(jsonb) from public, anon, authenticated;
revoke all on function replace_assignments(jsonb) from public, anon, authenticated;
revoke all on function swap_assignments(uuid, uuid, uuid, uuid) from public, anon, authenticated;

-- Make sure the server key (service_role) can use the tables and functions.
grant usage on schema public to service_role;
grant all on participants, assignments, settings to service_role;
grant execute on function replace_participants(jsonb) to service_role;
grant execute on function replace_assignments(jsonb) to service_role;
grant execute on function swap_assignments(uuid, uuid, uuid, uuid) to service_role;
