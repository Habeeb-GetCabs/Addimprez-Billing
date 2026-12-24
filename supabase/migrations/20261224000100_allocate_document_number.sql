-- Allocate document numbers atomically across all signed-in partners.
-- SECURITY INVOKER preserves the caller's RLS checks on document_counters.
create or replace function public.allocate_document_number(p_business_id uuid, p_document_type text)
returns bigint
language plpgsql
security invoker
set search_path = ''
as $$
declare
  allocated bigint;
begin
  update public.document_counters
     set next_value = next_value + 1
   where business_id = p_business_id
     and document_type = p_document_type
   returning next_value - 1 into allocated;

  if allocated is null then
    insert into public.document_counters (business_id, document_type, next_value)
    values (p_business_id, p_document_type, 2)
    on conflict (business_id, document_type)
    do update set next_value = public.document_counters.next_value + 1
    returning next_value - 1 into allocated;
  end if;

  return allocated;
end;
$$;

revoke all on function public.allocate_document_number(uuid, text) from public;
revoke all on function public.allocate_document_number(uuid, text) from anon;
grant execute on function public.allocate_document_number(uuid, text) to authenticated;
