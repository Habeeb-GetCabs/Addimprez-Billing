# Addimprez Billing — Supabase setup

Project: Addimprez Billing  
Project ref: `oppnbmfviocaalcsfyir`  
Region: Mumbai (`ap-south-1`)  
Business ID: `d20b73df-ecb5-4a5b-ad9c-c2b64eb1be7f`

## Frontend environment

Set these in the local `.env.local` file and in the hosting provider's environment variables:
- `VITE_SUPABASE_URL` — the Addimprez project URL
- `VITE_SUPABASE_PUBLISHABLE_KEY` — the project's publishable key

Only the publishable key belongs in the browser. Never put a Supabase secret or service-role key in Vite variables, source code, GitHub, or the Android app.

## Partner sign-in

The app now presents a name selector and personal PIN field. Supabase Auth verifies the PIN as the account password; the PIN is never checked in browser code or stored in the application database as plaintext.

Create these four Auth users in Supabase Dashboard → Authentication → Users → Add user. Use the exact internal email aliases below, set the supplied random PIN as the password, and mark the email as confirmed. These are internal login identifiers only; partners do not need access to an email inbox.

| Partner | Internal Auth email | Membership role |
|---|---|---|
| Noufal | `noufal@staff.addimprez.app` | `admin` |
| Abbas | `abbas@staff.addimprez.app` | `billing_user` |
| Sanfar | `sanfar@staff.addimprez.app` | `billing_user` |
| Gokul | `gokul@staff.addimprez.app` | `billing_user` |

After all four Auth users have been created, run this SQL in the Supabase SQL Editor to attach the accounts to Addimprez:

```sql
insert into public.business_memberships (business_id, user_id, display_name, role)
select b.id, u.id, v.display_name, v.role
from public.businesses b
cross join (values
  ('Noufal', 'noufal@staff.addimprez.app', 'admin'),
  ('Abbas', 'abbas@staff.addimprez.app', 'billing_user'),
  ('Sanfar', 'sanfar@staff.addimprez.app', 'billing_user'),
  ('Gokul', 'gokul@staff.addimprez.app', 'billing_user')
) as v(display_name, email, role)
join auth.users u on lower(u.email) = v.email
where b.slug = 'addimprez'
on conflict (business_id, user_id) do update
set display_name = excluded.display_name,
    role = excluded.role,
    is_active = true;
```

Use a different random 12-digit PIN for every partner. Deliver each PIN privately to its owner. Do not put PINs in GitHub, SQL, shared documents, or chat groups. If a PIN is exposed, reset that user's password in Supabase Auth.

## Access model

- Noufal has the `admin` membership role and can read all billing documents and audit history.
- Abbas, Sanfar, and Gokul have the `billing_user` role and can read or modify only documents they created.
- Customer/product/category records are shared and all active partners can maintain them.
- Business settings are shared; settings changes remain restricted to Noufal.
- The database Row Level Security policies, not just the screen, enforce document ownership.
- Each document records its creator and business; document numbering is allocated centrally to avoid collisions.
- Billing document changes are recorded in `audit_logs`; only Noufal can read the audit log.

## Current implementation boundary

The partner login screen, Supabase session gate, shared workspace reads/writes, document ownership, and cloud document numbering are implemented on `feature/supabase-multiuser-auth`. The Android build workflow now supplies the browser-safe Supabase URL and publishable key. This branch remains a draft pending a successful CI build, four Auth user accounts and membership rows, and end-to-end tests on separate partner devices. Do not merge or deploy to production until those checks pass.

## Shared document numbering

The migration `supabase/migrations/20261224000100_allocate_document_number.sql` adds `public.allocate_document_number(business_id, document_type)`. It atomically allocates the next quotation, cash-bill, or invoice number across partners. The function runs as `SECURITY INVOKER`, so the existing `document_counters` RLS policies remain in force. It is already applied to the connected Addimprez Supabase project; keep the migration in source control for reproducible setup.


The migration `supabase/migrations/20261224000200_shared_records_member_write.sql` allows all active business members to maintain shared customer, product, and category records. It does not change the document ownership policies.
