# IRON FRONT — central account moderation setup

The browser app is hosted on GitHub Pages. GitHub Pages is static hosting, so it cannot store one shared account list or enforce bans across devices by itself. The central account directory and persistent bans use the Supabase Auth service and the Edge Function in `supabase/functions/admin-accounts`.

## 1. Connect the browser app

Create or open the Supabase project, then copy its Project URL and Publishable Key from the project's Connect dialog or Settings → API Keys.

Put those public client values in `auth-config.js`:

- `url`: the Project URL
- `publishableKey`: the Publishable Key

Do not put a Supabase Secret Key or legacy `service_role` key in this file.

## 2. Configure automatic function deployment

In the GitHub repository settings, add these Actions repository secrets:

- `SUPABASE_ACCESS_TOKEN`: a Supabase personal access token with permission to deploy functions.
- `SUPABASE_PROJECT_ID`: the project reference ID from the Supabase project URL.

After both secrets exist, the workflow `.github/workflows/deploy-admin-accounts.yml` deploys `admin-accounts` when its source changes. It can also be started manually from GitHub Actions.

## 3. Set the administrator role

The Edge Function deliberately checks the signed-in user's Supabase Auth `app_metadata.role` and only permits the value `admin`. Assign that role to the intended administrator account from a trusted server-side/admin environment. Do not trust a role or password supplied by browser JavaScript.

## Important limits

- Only accounts registered through the connected Supabase Auth project appear in the central list.
- Old accounts stored only in another browser's localStorage cannot be discovered or migrated automatically.
- The Edge Function lists all Supabase Auth pages, including users who are offline, and applies bans through Supabase Auth.
- Never commit a Supabase Secret Key, service-role key, personal access token, or password to this repository.
