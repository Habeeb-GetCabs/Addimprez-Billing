-- Shared customer, product and category records are visible to all active
-- business members and may be maintained by any active partner.
-- Billing document visibility remains separately controlled by document ownership
-- and the admin role in billing_documents RLS.
drop policy if exists "Admins delete shared records" on public.business_records;
drop policy if exists "Admins insert shared records" on public.business_records;
drop policy if exists "Admins update shared records" on public.business_records;
drop policy if exists "Members insert shared records" on public.business_records;
drop policy if exists "Members update shared records" on public.business_records;
drop policy if exists "Members delete shared records" on public.business_records;

create policy "Members insert shared records"
  on public.business_records for insert to authenticated
  with check (private.is_business_member(business_id));

create policy "Members update shared records"
  on public.business_records for update to authenticated
  using (private.is_business_member(business_id))
  with check (private.is_business_member(business_id));

create policy "Members delete shared records"
  on public.business_records for delete to authenticated
  using (private.is_business_member(business_id));
