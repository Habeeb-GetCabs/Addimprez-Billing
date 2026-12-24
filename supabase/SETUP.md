# Addimprez Billing — Supabase setup

Project: Addimprez Billing  
Project ref: `oppnbmfviocaalcsfyir`  
Region: Mumbai (`ap-south-1`)  
Business ID: `d20b73df-ecb5-4a5b-ad9c-c2b64eb1be7f`

## Frontend environment

Copy `.env.example` to `.env.local` and set:
- `VITE_SUPABASE_URL` to the project URL
- `VITE_SUPABASE_PUBLISHABLE_KEY` to the project's publishable key

Only the publishable key belongs in the browser. Never put a Supabase secret or service-role key in Vite variables, source code, GitHub, or the Android app.

## Initial staff provisioning

Create each staff identity in Supabase Dashboard → Authentication → Users using an invitation or secure password-reset flow. Do not commit passwords or PINs.

After each Auth user exists, add their membership in SQL Editor. Replace the email with the exact email used for that Auth user:

```sql
insert into public.business_memberships (business_id, user_id, display_name, role)
select b.id, u.id, 'Noufal', 'admin'
from public.businesses b
join auth.users u on u.email = 'NOUFAL_EMAIL'
where b.slug = 'addimprez';
```

Repeat for Abbas, Sanfar, and Gokul with role `billing_user`. Each user must have their own Auth identity. Do not share one login between employees.

## Access model

- Noufal: admin role; intended to review all quotations, invoices, customers, settings, staff, and audit history.
- Abbas, Sanfar, Gokul: billing_user role; document rows are scoped to the creator, while business catalog and customer data are shared.
- Every billing document stores its creator and business.
- Document numbering is allocated through a database function to avoid collisions between devices.
- Document insert/update/delete events are recorded in `audit_logs`; only admins can read that log.
- Row Level Security is enabled on all public tables.

## Important implementation note

This commit establishes the database schema and project configuration. The existing app still uses browser localStorage for its billing screens; the next application integration step must replace that storage path with Supabase-backed reads/writes before employees use the system for live shared billing.
