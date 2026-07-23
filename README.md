# PNC StockFlow

Responsive consumable-material stock management for PNC Inc., built with React, Supabase, and Netlify.

## Included

- Admin, Supervisor, and User roles
- Admin-only user management with per-user duplicate-delete permission
- Receive-material workflow with required-field validation and receiver selection
- Search by internal or manufacturing part number
- Sortable, resizable, show/hide inventory columns
- Grouped material results with individual receipt-lot detail
- Editable expiry and New / Open / Using / Finished status
- Light-red, permanently locked Finished records (UI plus database trigger)
- Responsive desktop and mobile layouts
- Supabase Auth, RLS policies, indexes, and an admin-only user-creation Edge Function
- Netlify build, SPA redirect, and security headers

Without environment variables the app opens in a fully interactive demo workspace. Demo changes persist in the browser.

## Local development

```powershell
npm install
npm run dev
```

The production build is:

```powershell
npm run build
```

## Supabase setup

1. Create a Supabase project.
2. Open the Supabase SQL Editor and run [`supabase/schema.sql`](./supabase/schema.sql).
3. In Authentication > Users, create the first administrator with an email in the internal username format, for example `admin@stockflow.pnc.local`. Copy its UUID.
4. Bootstrap its profile in the SQL Editor (replace the UUID and details):

```sql
insert into public.profiles
  (id, first_name, last_name, department, username, role, can_delete)
values
  ('AUTH-USER-UUID', 'First', 'Last', 'Warehouse', 'admin', 'Admin', true);
```

5. Deploy the admin function from [`supabase/functions/create-user/index.ts`](./supabase/functions/create-user/index.ts) with JWT verification enabled.

If the Supabase CLI is installed:

```powershell
supabase functions deploy create-user
```

If you are using the Supabase Dashboard instead:

- Open your project in Supabase.
- Go to **Edge Functions**.
- Create a new function named `create-user`.
- Replace the generated code with the contents of [`supabase/functions/create-user/index.ts`](./supabase/functions/create-user/index.ts).
- Deploy the function.

6. Copy `.env.example` to `.env.local` and set:

```text
VITE_SUPABASE_URL=https://your-project-ref.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_your_key
VITE_CREATE_USER_FUNCTION=create-user
```

Only the publishable key belongs in the browser. Never add the service-role key to a `VITE_` variable. The Edge Function receives `SUPABASE_SERVICE_ROLE_KEY` from Supabase's managed function environment.
If your Supabase Dashboard shows a different function slug in the function URL, set `VITE_CREATE_USER_FUNCTION` to that slug.

The sign-in field accepts either a full Supabase Auth email or an internal username. A username is converted to `username@stockflow.pnc.local` behind the scenes; full corporate emails are used unchanged.

## Netlify deployment

Push this folder to a Git repository and import it in Netlify, or link it with the CLI. The included `netlify.toml` provides the build and SPA routing settings.

Set these environment variables in Netlify:

- `VITE_SUPABASE_URL`
- `VITE_SUPABASE_PUBLISHABLE_KEY`
- `VITE_CREATE_USER_FUNCTION`

Then deploy:

```powershell
netlify deploy
netlify deploy --prod
```

Use the preview deploy first. Do not put Supabase service-role or secret keys in Netlify client variables.

## Permission model

- **Admin:** all pages, user creation, and duplicate deletion.
- **Supervisor:** material workflows; duplicate deletion only when `can_delete` is enabled.
- **User:** receive, search, and update unfinished material status; duplicate deletion only when explicitly enabled.
- **Finished:** immutable for every role. The database trigger blocks updates and deletes even if a client bypasses the interface.
