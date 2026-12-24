alter table public.billing_documents
  add column if not exists created_by_name text;

update public.billing_documents d
set created_by_name = m.display_name
from public.business_memberships m
where m.business_id = d.business_id
  and m.user_id = d.created_by
  and (d.created_by_name is null or d.created_by_name = '');
