-- =========================================================
-- Business Solution HRMS · database
-- Plain PostgreSQL. The only Supabase-specific parts are auth.users and
-- auth.uid() (who is signed in). To move to AWS (RDS + Cognito), replace
-- auth.uid() with the signed-in user id from your API layer.
--
-- Run once in Supabase: SQL Editor → New query → paste this file → Run.
-- Safe to run again (drops and recreates the policies and functions).
-- =========================================================

create extension if not exists pgcrypto;

-- ---------- tables ----------
create table if not exists public.companies (
  id          uuid primary key default gen_random_uuid(),
  name        text not null,
  created_by  uuid not null,
  created_at  timestamptz not null default now()
);

-- who belongs to which company, with which role
create table if not exists public.members (
  company_id  uuid not null references public.companies(id) on delete cascade,
  user_id     uuid not null references auth.users(id) on delete cascade,
  email       text not null,
  name        text not null default '',
  role        text not null check (role in ('HR Manager', 'HR Admin', 'Recruiter', 'Manager', 'Employee')),
  employee_id text,
  created_at  timestamptz not null default now(),
  primary key (company_id, user_id)
);

-- people HR has invited; they join automatically when they sign up with this email
create table if not exists public.invites (
  company_id  uuid not null references public.companies(id) on delete cascade,
  email       text not null,
  name        text not null default '',
  role        text not null check (role in ('HR Manager', 'HR Admin', 'Recruiter', 'Manager', 'Employee')),
  employee_id text,
  invited_by  uuid,
  created_at  timestamptz not null default now(),
  primary key (company_id, email)
);

-- every HR record (employees, punches, leaves, payroll runs, letters …), one row each.
-- coll = which list it belongs to; emp_id = whose record it is (for "see only my own");
-- manager_id is filled for employee rows (for "managers see their team").
create table if not exists public.records (
  company_id  uuid not null references public.companies(id) on delete cascade,
  coll        text not null,
  id          text not null,
  emp_id      text,
  manager_id  text,
  data        jsonb not null,
  updated_at  timestamptz not null default now(),
  updated_by  uuid,
  primary key (company_id, coll, id)
);
create index if not exists records_emp on public.records (company_id, coll, emp_id);
create index if not exists records_device_sn on public.records ((data ->> 'sn')) where coll = 'devices';

-- ---------- helpers (run with owner rights so policies don't loop) ----------
create or replace function public.my_role(c uuid) returns text
language sql stable security definer set search_path = public as $$
  select role from members where company_id = c and user_id = auth.uid()
$$;

create or replace function public.my_emp(c uuid) returns text
language sql stable security definer set search_path = public as $$
  select employee_id from members where company_id = c and user_id = auth.uid()
$$;

create or replace function public.is_hr(c uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select role in ('HR Manager', 'HR Admin') from members where company_id = c and user_id = auth.uid()), false)
$$;

-- is employee e (in company c) one of my direct reports?
create or replace function public.is_my_report(c uuid, e text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from records r
    where r.company_id = c and r.coll = 'employees' and r.id = e
      and r.manager_id is not null and r.manager_id = (select employee_id from members where company_id = c and user_id = auth.uid())
  )
$$;

-- ---------- table access ----------
-- Signed-in users may use the tables (the policies below decide which rows);
-- visitors who are not signed in get nothing.
grant usage on schema public to authenticated;
grant select, update on public.companies to authenticated;
grant select, update, delete on public.members to authenticated;
grant select, insert, update, delete on public.invites to authenticated;
grant select, insert, update, delete on public.records to authenticated;
revoke all on public.companies, public.members, public.invites, public.records from anon;

-- ---------- row level security ----------
alter table public.companies enable row level security;
alter table public.members   enable row level security;
alter table public.invites   enable row level security;
alter table public.records   enable row level security;

drop policy if exists companies_read   on public.companies;
drop policy if exists companies_update on public.companies;
create policy companies_read   on public.companies for select using (public.my_role(id) is not null);
create policy companies_update on public.companies for update using (public.is_hr(id)) with check (public.is_hr(id));

drop policy if exists members_read  on public.members;
drop policy if exists members_hr    on public.members;
drop policy if exists members_hr_del on public.members;
create policy members_read   on public.members for select using (user_id = auth.uid() or public.is_hr(company_id));
create policy members_hr     on public.members for update using (public.is_hr(company_id)) with check (public.is_hr(company_id));
create policy members_hr_del on public.members for delete using (public.is_hr(company_id) and user_id <> auth.uid());

drop policy if exists invites_hr on public.invites;
create policy invites_hr on public.invites for all using (public.is_hr(company_id)) with check (public.is_hr(company_id));

drop policy if exists records_hr          on public.records;
drop policy if exists records_read        on public.records;
drop policy if exists records_insert_self on public.records;
drop policy if exists records_update_self on public.records;

-- HR: everything in their company
create policy records_hr on public.records for all
  using (public.is_hr(company_id)) with check (public.is_hr(company_id));

-- everyone else: shared reference data, the staff directory (no salary or bank details:
-- those live in 'employee_private'), their own records, and their team's or hiring data by role
create policy records_read on public.records for select using (
  public.my_role(company_id) is not null and (
    coll in ('company', 'branches', 'functions', 'departments', 'sections', 'roles', 'shifts', 'holidays', 'policies', 'templates', 'employees')
    or emp_id = public.my_emp(company_id)
    or (public.my_role(company_id) in ('Manager', 'Recruiter') and coll in ('jobs', 'candidates', 'interviews'))
    or (public.my_role(company_id) = 'Manager' and coll in ('punches', 'leaves', 'reviews') and public.is_my_report(company_id, emp_id))
  )
);

create policy records_insert_self on public.records for insert with check (
  public.my_role(company_id) is not null and (
    coll = 'audit'
    or (coll in ('punches', 'leaves', 'acks', 'requisitions') and emp_id = public.my_emp(company_id))
    or (public.my_role(company_id) in ('Manager', 'Recruiter') and coll in ('candidates', 'interviews'))
    or (public.my_role(company_id) = 'Recruiter' and coll = 'jobs')
  )
);

create policy records_update_self on public.records for update
  using (
    public.my_role(company_id) is not null and (
      (coll in ('leaves', 'acks') and emp_id = public.my_emp(company_id))
      or (public.my_role(company_id) in ('Manager', 'Recruiter') and coll in ('candidates', 'interviews'))
      or (public.my_role(company_id) = 'Recruiter' and coll = 'jobs')
      or (public.my_role(company_id) = 'Manager' and coll in ('leaves', 'reviews', 'employees') and public.is_my_report(company_id, emp_id))
    )
  )
  with check (
    public.my_role(company_id) is not null and (
      (coll in ('leaves', 'acks') and emp_id = public.my_emp(company_id))
      or (public.my_role(company_id) in ('Manager', 'Recruiter') and coll in ('candidates', 'interviews'))
      or (public.my_role(company_id) = 'Recruiter' and coll = 'jobs')
      or (public.my_role(company_id) = 'Manager' and coll in ('leaves', 'reviews', 'employees') and public.is_my_report(company_id, emp_id))
    )
  );

-- Extra checks the policies can't express:
--  * only HR or the person's manager can approve/reject leave
--  * managers may change only the leave balance on a team member's record
--  * staff can add only app punches for themselves (machine punches come from the server)
--  * staff can raise hiring requests (status pending) but only HR decides them
create or replace function public.guard_records() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  new.updated_at := now();
  new.updated_by := auth.uid();
  if auth.uid() is null or public.is_hr(new.company_id) then return new; end if;

  if new.coll = 'leaves' and coalesce(new.data ->> 'status', 'pending') <> 'pending'
     and not public.is_my_report(new.company_id, new.emp_id)
     and not (tg_op = 'UPDATE' and new.data ->> 'status' = old.data ->> 'status') then
    raise exception 'Only HR or the manager can approve or reject leave';
  end if;

  if new.coll = 'employees' and tg_op = 'UPDATE' and (new.data - 'leave') is distinct from (old.data - 'leave') then
    raise exception 'Only HR can change employee details';
  end if;

  if new.coll = 'requisitions' and (tg_op = 'UPDATE' or coalesce(new.data ->> 'status', '') <> 'pending') then
    raise exception 'Only HR can approve or change a hiring request';
  end if;

  if new.coll = 'punches' and coalesce(new.data ->> 'src', '') <> 'mobile' then
    raise exception 'Only app punches can be added from a staff account';
  end if;
  return new;
end $$;

drop trigger if exists records_guard on public.records;
create trigger records_guard before insert or update on public.records
  for each row execute function public.guard_records();

-- ---------- sign-up helpers ----------
-- New company: the signed-in user becomes its HR Manager.
create or replace function public.create_company(company_name text, my_name text default '') returns uuid
language plpgsql security definer set search_path = public as $$
declare cid uuid; mail text;
begin
  if auth.uid() is null then raise exception 'Sign in first'; end if;
  if coalesce(trim(company_name), '') = '' then raise exception 'Company name is required'; end if;
  select email into mail from auth.users where id = auth.uid();
  insert into companies (name, created_by) values (trim(company_name), auth.uid()) returning id into cid;
  insert into members (company_id, user_id, email, name, role) values (cid, auth.uid(), mail, coalesce(trim(my_name), ''), 'HR Manager');
  return cid;
end $$;

-- Join every company that invited my (confirmed) email address.
create or replace function public.accept_invites() returns integer
language plpgsql security definer set search_path = public as $$
declare mail text; confirmed timestamptz; n integer;
begin
  if auth.uid() is null then return 0; end if;
  select lower(email), email_confirmed_at into mail, confirmed from auth.users where id = auth.uid();
  if confirmed is null then return 0; end if;
  insert into members (company_id, user_id, email, name, role, employee_id)
    select company_id, auth.uid(), mail, name, role, employee_id from invites where lower(email) = mail
  on conflict (company_id, user_id) do nothing;
  get diagnostics n = row_count;
  delete from invites where lower(email) = mail;
  return n;
end $$;

-- My companies, for the company picker after sign-in.
create or replace function public.my_companies() returns table (company_id uuid, company_name text, role text, employee_id text, name text, email text)
language sql stable security definer set search_path = public as $$
  select m.company_id, c.name, m.role, m.employee_id, m.name, m.email
  from members m join companies c on c.id = m.company_id
  where m.user_id = auth.uid() order by c.created_at
$$;

revoke all on function public.create_company(text, text) from public, anon;
revoke all on function public.accept_invites() from public, anon;
revoke all on function public.my_companies() from public, anon;
grant execute on function public.create_company(text, text) to authenticated;
grant execute on function public.accept_invites() to authenticated;
grant execute on function public.my_companies() to authenticated;
