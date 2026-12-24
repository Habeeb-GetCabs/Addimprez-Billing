-- Addimprez multi-user billing foundation
-- Baseline schema for the Addimprez Billing Supabase project.
create extension if not exists pgcrypto;
create schema if not exists private;
revoke all on schema private from public, anon;
grant usage on schema private to authenticated;

create table public.businesses (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  slug text not null unique,
  created_at timestamptz not null default now()
);
insert into public.businesses(name,slug) values ('Addimprez','addimprez')
on conflict(slug) do nothing;

create table public.business_memberships (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  display_name text not null,
  role text not null check(role in ('admin','billing_user')),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  unique(business_id,user_id),
  unique(business_id,display_name)
);
create index business_memberships_user_idx on public.business_memberships(user_id,business_id);

create table public.billing_documents (
  id text primary key,
  business_id uuid not null references public.businesses(id) on delete cascade,
  created_by uuid not null references auth.users(id),
  document_type text not null check(document_type in ('QUOTATION','CASH_BILL','INVOICE')),
  document_number text not null,
  payload jsonb not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(business_id,document_type,document_number)
);
create index billing_documents_business_created_idx on public.billing_documents(business_id,created_at desc);
create index billing_documents_creator_idx on public.billing_documents(business_id,created_by,created_at desc);

create table public.business_records (
  id text not null,
  business_id uuid not null references public.businesses(id) on delete cascade,
  record_type text not null check(record_type in ('CUSTOMER','PRODUCT','CATEGORY')),
  payload jsonb not null,
  created_by uuid references auth.users(id),
  updated_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key(business_id,record_type,id)
);
create index business_records_lookup_idx on public.business_records(business_id,record_type);

create table public.business_settings (
  business_id uuid primary key references public.businesses(id) on delete cascade,
  payload jsonb not null,
  updated_by uuid references auth.users(id),
  updated_at timestamptz not null default now()
);

create table public.document_counters (
  business_id uuid not null references public.businesses(id) on delete cascade,
  document_type text not null check(document_type in ('QUOTATION','CASH_BILL','INVOICE')),
  next_value bigint not null check(next_value > 0),
  primary key(business_id,document_type)
);
insert into public.document_counters(business_id,document_type,next_value)
select b.id,v.document_type,v.next_value
from public.businesses b
cross join (values('QUOTATION',101::bigint),('CASH_BILL',1::bigint),('INVOICE',201::bigint)) v(document_type,next_value)
on conflict(business_id,document_type) do nothing;

create table public.audit_logs (
  id bigint generated always as identity primary key,
  business_id uuid not null references public.businesses(id) on delete cascade,
  actor_id uuid references auth.users(id),
  entity_type text not null,
  entity_id text not null,
  action text not null check(action in ('INSERT','UPDATE','DELETE')),
  before_data jsonb,
  after_data jsonb,
  created_at timestamptz not null default now()
);
create index audit_logs_business_created_idx on public.audit_logs(business_id,created_at desc);

-- These narrowly-scoped SECURITY DEFINER helpers are kept outside exposed schemas.
create or replace function private.is_business_member(p_business_id uuid)
returns boolean language sql stable security definer set search_path=''
as $$
  select exists(select 1 from public.business_memberships m
    where m.business_id=p_business_id and m.user_id=(select auth.uid()) and m.is_active=true);
$$;
create or replace function private.is_business_admin(p_business_id uuid)
returns boolean language sql stable security definer set search_path=''
as $$
  select exists(select 1 from public.business_memberships m
    where m.business_id=p_business_id and m.user_id=(select auth.uid()) and m.is_active=true and m.role='admin');
$$;
revoke all on function private.is_business_member(uuid) from public,anon,authenticated;
revoke all on function private.is_business_admin(uuid) from public,anon,authenticated;
grant execute on function private.is_business_member(uuid) to authenticated;
grant execute on function private.is_business_admin(uuid) to authenticated;

create or replace function public.next_document_sequence(p_business_id uuid,p_document_type text)
returns bigint language plpgsql security invoker set search_path=''
as $$
declare v_next bigint;
begin
  if (select auth.uid()) is null or not private.is_business_member(p_business_id) then
    raise exception 'Not an active business member';
  end if;
  if p_document_type not in ('QUOTATION','CASH_BILL','INVOICE') then
    raise exception 'Invalid document type';
  end if;
  insert into public.document_counters(business_id,document_type,next_value)
  values(p_business_id,p_document_type,2)
  on conflict(business_id,document_type)
  do update set next_value=public.document_counters.next_value+1
  returning next_value-1 into v_next;
  return v_next;
end;
$$;
revoke all on function public.next_document_sequence(uuid,text) from public,anon;
grant execute on function public.next_document_sequence(uuid,text) to authenticated;

create or replace function private.audit_billing_document_change()
returns trigger language plpgsql security definer set search_path=''
as $$
begin
  if tg_op='INSERT' then
    insert into public.audit_logs(business_id,actor_id,entity_type,entity_id,action,after_data)
    values(new.business_id,auth.uid(),'BILLING_DOCUMENT',new.id,'INSERT',new.payload);
    return new;
  elsif tg_op='UPDATE' then
    insert into public.audit_logs(business_id,actor_id,entity_type,entity_id,action,before_data,after_data)
    values(new.business_id,auth.uid(),'BILLING_DOCUMENT',new.id,'UPDATE',old.payload,new.payload);
    return new;
  else
    insert into public.audit_logs(business_id,actor_id,entity_type,entity_id,action,before_data)
    values(old.business_id,auth.uid(),'BILLING_DOCUMENT',old.id,'DELETE',old.payload);
    return old;
  end if;
end;
$$;
revoke all on function private.audit_billing_document_change() from public,anon,authenticated;
create trigger billing_documents_audit after insert or update or delete on public.billing_documents
for each row execute function private.audit_billing_document_change();

alter table public.businesses enable row level security;
alter table public.business_memberships enable row level security;
alter table public.billing_documents enable row level security;
alter table public.business_records enable row level security;
alter table public.business_settings enable row level security;
alter table public.document_counters enable row level security;
alter table public.audit_logs enable row level security;

create policy "Members can read their businesses" on public.businesses for select to authenticated
using(private.is_business_member(id));
create policy "Members can read their own membership" on public.business_memberships for select to authenticated
using(user_id=(select auth.uid()) or private.is_business_admin(business_id));
create policy "Admins insert memberships" on public.business_memberships for insert to authenticated
with check(private.is_business_admin(business_id));
create policy "Admins update memberships" on public.business_memberships for update to authenticated
using(private.is_business_admin(business_id)) with check(private.is_business_admin(business_id));
create policy "Admins delete memberships" on public.business_memberships for delete to authenticated
using(private.is_business_admin(business_id));

create policy "Members read business documents" on public.billing_documents for select to authenticated
using(private.is_business_member(business_id) and (created_by=(select auth.uid()) or private.is_business_admin(business_id)));
create policy "Members create own documents" on public.billing_documents for insert to authenticated
with check(private.is_business_member(business_id) and created_by=(select auth.uid()));
create policy "Owners or admins update documents" on public.billing_documents for update to authenticated
using(private.is_business_member(business_id) and (created_by=(select auth.uid()) or private.is_business_admin(business_id)))
with check(private.is_business_member(business_id) and (created_by=(select auth.uid()) or private.is_business_admin(business_id)));
create policy "Owners or admins delete documents" on public.billing_documents for delete to authenticated
using(private.is_business_member(business_id) and (created_by=(select auth.uid()) or private.is_business_admin(business_id)));

create policy "Members read shared business records" on public.business_records for select to authenticated
using(private.is_business_member(business_id));
create policy "Admins insert shared records" on public.business_records for insert to authenticated
with check(private.is_business_admin(business_id));
create policy "Admins update shared records" on public.business_records for update to authenticated
using(private.is_business_admin(business_id)) with check(private.is_business_admin(business_id));
create policy "Admins delete shared records" on public.business_records for delete to authenticated
using(private.is_business_admin(business_id));
create policy "Members read business settings" on public.business_settings for select to authenticated
using(private.is_business_member(business_id));
create policy "Admins insert business settings" on public.business_settings for insert to authenticated
with check(private.is_business_admin(business_id));
create policy "Admins update business settings" on public.business_settings for update to authenticated
using(private.is_business_admin(business_id)) with check(private.is_business_admin(business_id));
create policy "Admins delete business settings" on public.business_settings for delete to authenticated
using(private.is_business_admin(business_id));
create policy "Members read document counters" on public.document_counters for select to authenticated
using(private.is_business_member(business_id));
create policy "Members allocate document counters" on public.document_counters for insert to authenticated
with check(private.is_business_member(business_id));
create policy "Members advance document counters" on public.document_counters for update to authenticated
using(private.is_business_member(business_id)) with check(private.is_business_member(business_id));
create policy "Admins read audit logs" on public.audit_logs for select to authenticated
using(private.is_business_admin(business_id));

grant select on public.businesses,public.business_memberships,public.billing_documents,public.business_records,public.business_settings,public.document_counters,public.audit_logs to authenticated;
grant insert,update,delete on public.billing_documents to authenticated;
grant insert,update,delete on public.business_memberships,public.business_records,public.business_settings to authenticated;
grant insert,update on public.document_counters to authenticated;
