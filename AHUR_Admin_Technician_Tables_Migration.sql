-- Arman's Home Utility Repair
-- Simple staff membership migration for schema V2.
-- Run ONCE after armans_home_utility_repair_schema_v2.sql.
-- This creates a dedicated admins table and continues to use technician_profiles
-- as the source of truth for technician accounts. Passwords stay in Supabase Auth.

begin;

-- 1) Dedicated Admin table. An email can be entered in Supabase Table Editor;
-- the trigger below resolves its matching Auth user_id automatically.
create table if not exists public.admins (
  user_id uuid primary key references auth.users(id) on delete cascade,
  email text,
  full_name text not null default '',
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  created_by uuid references auth.users(id) on delete set null,
  notes text
);

-- Upgrade safely if the earlier basic admins table was already created.
alter table public.admins add column if not exists email text;
alter table public.admins add column if not exists full_name text not null default '';
alter table public.admins add column if not exists is_active boolean not null default true;
alter table public.admins add column if not exists created_at timestamptz not null default now();
alter table public.admins add column if not exists created_by uuid references auth.users(id) on delete set null;
alter table public.admins add column if not exists notes text;

-- Keep the admin directory readable in Table Editor and keep email mapped to Auth.
create or replace function public.fill_admin_identity()
returns trigger
language plpgsql
security definer
set search_path = public, auth, pg_temp
as $$
declare
  v_email text;
  v_full_name text;
begin
  if new.user_id is null then
    if nullif(trim(coalesce(new.email, '')), '') is null then
      raise exception 'Enter an existing Supabase Auth email address.';
    end if;

    select u.id, u.email, coalesce(u.raw_user_meta_data ->> 'full_name', '')
      into new.user_id, v_email, v_full_name
    from auth.users u
    where lower(u.email) = lower(trim(new.email))
    limit 1;

    if new.user_id is null then
      raise exception 'No Supabase Auth account exists for email: %', new.email;
    end if;
  else
    select u.email, coalesce(u.raw_user_meta_data ->> 'full_name', '')
      into v_email, v_full_name
    from auth.users u
    where u.id = new.user_id;

    if not found then
      raise exception 'The selected user_id does not exist in Supabase Auth.';
    end if;

    if nullif(trim(coalesce(new.email, '')), '') is not null
       and lower(trim(new.email)) <> lower(coalesce(v_email, '')) then
      raise exception 'The email must match the selected Supabase Auth account.';
    end if;
  end if;

  new.email := v_email;
  if nullif(trim(coalesce(new.full_name, '')), '') is null then
    new.full_name := v_full_name;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_fill_admin_identity on public.admins;
create trigger trg_fill_admin_identity
before insert or update of user_id, email on public.admins
for each row execute function public.fill_admin_identity();

-- Populate the display fields for rows created by the earlier basic admins migration.
update public.admins a
set email = u.email,
    full_name = coalesce(nullif(a.full_name, ''), u.raw_user_meta_data ->> 'full_name', '')
from auth.users u
where u.id = a.user_id;

create unique index if not exists admins_email_lower_uidx
  on public.admins (lower(email)) where email is not null;

alter table public.admins enable row level security;
drop policy if exists admins_select_self on public.admins;
create policy admins_select_self on public.admins
  for select to authenticated
  using (user_id = (select auth.uid()));
grant select on public.admins to authenticated;
revoke insert, update, delete on public.admins from anon, authenticated;

-- 2) Preserve existing staff accounts that were previously assigned user_roles.
-- If your owner account already had admin/dispatcher access, it is copied here.
insert into public.admins (user_id)
select distinct ur.user_id
from public.user_roles ur
where ur.role in ('admin','dispatcher','finance','support')
on conflict (user_id) do nothing;

-- Existing technician memberships are copied to the technician profile table.
insert into public.technician_profiles (user_id, staff_code, specialty, is_available)
select distinct
  ur.user_id,
  'TECH-' || upper(substr(replace(ur.user_id::text, '-', ''), 1, 8)),
  'General repair',
  true
from public.user_roles ur
join public.profiles p on p.id = ur.user_id
where ur.role = 'technician'
on conflict (user_id) do nothing;

-- 3) Authorization now reads from admins / technician_profiles, not user_roles.
create or replace function public.has_role(required_role public.app_role)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select case
    when required_role = 'technician'::public.app_role then exists (
      select 1 from public.technician_profiles tp
      where tp.user_id = (select auth.uid())
    )
    else exists (
      select 1 from public.admins a
      where a.user_id = (select auth.uid()) and a.is_active = true
    )
  end;
$$;

create or replace function public.has_any_role(required_roles public.app_role[])
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select
    (
      required_roles && array['admin','dispatcher','finance','support']::public.app_role[]
      and exists (
        select 1 from public.admins a
        where a.user_id = (select auth.uid()) and a.is_active = true
      )
    )
    or
    (
      'technician'::public.app_role = any(required_roles)
      and exists (
        select 1 from public.technician_profiles tp
        where tp.user_id = (select auth.uid())
      )
    );
$$;

-- 4) Technician assignment checks technician_profiles rather than legacy user_roles.
create or replace function public.admin_manage_request(
  p_request_id uuid,
  p_status text,
  p_technician_id uuid default null,
  p_starts_at timestamptz default null,
  p_ends_at timestamptz default null
) returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_tech_ok boolean;
begin
  if not public.has_role('admin') then
    raise exception 'Not authorized.';
  end if;

  if p_technician_id is not null then
    select exists (
      select 1 from public.technician_profiles
      where user_id = p_technician_id
    ) into v_tech_ok;

    if not v_tech_ok then
      raise exception 'Selected user is not a technician account.';
    end if;

    if exists (
      select 1 from public.technician_profiles
      where user_id = p_technician_id and not is_available
    ) then
      raise exception 'Selected technician is marked Off Duty.';
    end if;
  end if;

  update public.service_requests
  set status = p_status,
      assigned_technician_id = p_technician_id
  where id = p_request_id;

  if not found then
    raise exception 'Request not found.';
  end if;

  if p_technician_id is not null and p_starts_at is not null and p_ends_at is not null then
    insert into public.job_appointments (
      request_id, technician_id, starts_at, ends_at, status, scheduled_by
    ) values (
      p_request_id, p_technician_id, p_starts_at, p_ends_at, 'scheduled', auth.uid()
    )
    on conflict (request_id) where status in ('scheduled','confirmed')
    do update set
      technician_id = excluded.technician_id,
      starts_at = excluded.starts_at,
      ends_at = excluded.ends_at,
      status = 'scheduled',
      scheduled_by = auth.uid();
  else
    update public.job_appointments
    set status = 'cancelled',
        cancellation_reason = 'Appointment removed or returned to unscheduled status',
        updated_at = now()
    where request_id = p_request_id
      and status in ('scheduled','confirmed');
  end if;
end;
$$;

commit;

-- AFTER RUNNING THIS MIGRATION:
-- * To add your first admin manually, create the email/password in Supabase Auth first.
--   Then open Table Editor > admins > Insert row and enter that Auth email.
--   The trigger automatically fills user_id and full_name. Do not enter a password here.
-- * To deactivate an admin, set admins.is_active = false or delete the admins row.
-- * To add a technician, sign in to admin.html > Technicians > Add technician.
--   Apps Script creates the Auth account, inserts technician_profiles and emails a
--   password-setup link. No SQL is needed for ordinary technician additions.
-- * Do not delete user_roles yet; it is retained for compatibility/rollback only.
