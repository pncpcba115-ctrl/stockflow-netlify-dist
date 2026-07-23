-- PNC StockFlow initial schema. Apply in Supabase SQL Editor or convert to a migration.
create extension if not exists pgcrypto;
create schema if not exists private;

do $$ begin
  create type public.user_role as enum ('Admin', 'Supervisor', 'User');
exception when duplicate_object then null; end $$;
do $$ begin
  create type public.material_status as enum ('New', 'Open', 'Using', 'Finished');
exception when duplicate_object then null; end $$;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  first_name text not null,
  last_name text not null,
  department text not null default '',
  username text not null unique check (username = lower(username)),
  role public.user_role not null default 'User',
  can_delete boolean not null default false,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.materials (
  id uuid primary key default gen_random_uuid(),
  received_date date not null default current_date,
  internal_part_number text not null default '',
  manufacturing_part_number text not null,
  manufacturer text not null,
  quantity integer not null check (quantity > 0),
  lot_code text not null default '',
  date_code text not null default '',
  expiry_date date,
  storage_location text not null default '',
  misc_info text not null default '',
  receiver_id uuid references public.profiles(id),
  receiver_name text not null,
  status public.material_status not null default 'New',
  created_by uuid not null references public.profiles(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists materials_mpn_idx on public.materials (manufacturing_part_number);
create index if not exists materials_internal_part_idx on public.materials (internal_part_number);
create index if not exists materials_status_idx on public.materials (status);
create index if not exists materials_expiry_idx on public.materials (expiry_date);
create index if not exists materials_created_by_idx on public.materials (created_by);

create or replace function private.current_user_is_admin()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.profiles
    where id = (select auth.uid()) and role = 'Admin' and active
  );
$$;

create or replace function private.current_user_is_active()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.profiles
    where id = (select auth.uid()) and active
  );
$$;

create or replace function private.current_user_can_delete()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.profiles
    where id = (select auth.uid()) and active and (role = 'Admin' or can_delete)
  );
$$;

revoke all on function private.current_user_is_admin() from public;
revoke all on function private.current_user_is_active() from public;
revoke all on function private.current_user_can_delete() from public;
grant usage on schema private to authenticated;
grant execute on function private.current_user_is_admin() to authenticated;
grant execute on function private.current_user_is_active() to authenticated;
grant execute on function private.current_user_can_delete() to authenticated;

create or replace function private.protect_finished_material()
returns trigger language plpgsql set search_path = '' as $$
begin
  if old.status = 'Finished' then
    raise exception 'Finished material records are locked and cannot be changed';
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end;
$$;

drop trigger if exists protect_finished_material_update on public.materials;
create trigger protect_finished_material_update before update on public.materials
for each row execute function private.protect_finished_material();
drop trigger if exists protect_finished_material_delete on public.materials;
create trigger protect_finished_material_delete before delete on public.materials
for each row execute function private.protect_finished_material();

alter table public.profiles enable row level security;
alter table public.materials enable row level security;

drop policy if exists "Team profiles are visible to active users" on public.profiles;
create policy "Team profiles are visible to active users" on public.profiles for select to authenticated
using ((select private.current_user_is_active()));

drop policy if exists "Users can update their own basic profile" on public.profiles;
create policy "Users can update their own basic profile" on public.profiles for update to authenticated
using (id = (select auth.uid())) with check (id = (select auth.uid()));

drop policy if exists "Active users can view materials" on public.materials;
create policy "Active users can view materials" on public.materials for select to authenticated
using ((select private.current_user_is_active()));

drop policy if exists "Active users can receive materials" on public.materials;
create policy "Active users can receive materials" on public.materials for insert to authenticated
with check (created_by = (select auth.uid()) and (select private.current_user_is_active()));

drop policy if exists "Active users can update unfinished materials" on public.materials;
create policy "Active users can update unfinished materials" on public.materials for update to authenticated
using (status <> 'Finished' and (select private.current_user_is_active()))
with check (created_by is not null);

drop policy if exists "Authorized users can delete duplicates" on public.materials;
create policy "Authorized users can delete duplicates" on public.materials for delete to authenticated
using (status <> 'Finished' and (select private.current_user_can_delete()));

grant select on public.profiles to authenticated;
grant update (first_name, last_name, department) on public.profiles to authenticated;
grant select, insert, delete on public.materials to authenticated;
grant update (quantity, expiry_date, status) on public.materials to authenticated;
revoke all on public.profiles, public.materials from anon;

comment on table public.materials is 'Individual consumable receipt lots. Finished rows are immutable.';
