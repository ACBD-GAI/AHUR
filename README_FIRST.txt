ARMAN'S HOME UTILITY REPAIR — GITHUB / VERCEL DEPLOYMENT

UPLOAD THE CONTENTS OF THIS FOLDER TO THE ROOT OF ONE GITHUB REPOSITORY.
Do not upload only the ZIP file. Extract it and upload its CONTENTS (not the enclosing folder).

PUBLIC WEBSITE FILES
- index.html       Customer portal: /
- admin.html       Admin portal: /admin.html
- technician.html  Technician portal: /technician.html
- ahr-config.js    Public Supabase URL/key + same-origin API path
- ahr-shared.js    Shared Supabase connector for all portals
- api/ahur.js      Vercel serverless proxy to Apps Script (prevents browser CORS issues)

KEEP THESE FILENAMES EXACTLY AS WRITTEN, INCLUDING LOWERCASE.

SETUP-ONLY FILES
- setup/armans_home_utility_repair_schema_v2.sql
- setup/AHUR_Apps_Script_Code.gs
- setup/AHUR_Integration_Setup_README.md
The .vercelignore keeps setup documentation and SQL from being published as public website files.

VERCEL ENVIRONMENT VARIABLE REQUIRED
Open Vercel > your project > Settings > Environment Variables. Add:

Name:  AHUR_APPS_SCRIPT_URL
Value: the deployed Google Apps Script Web App URL ending in /exec

Use Production, Preview and Development environments as appropriate, then redeploy.
Do NOT put any Supabase service_role/secret key in Vercel browser files or GitHub.
The Supabase service_role key remains in Google Apps Script Script Properties only.

SUPABASE BROWSER CONFIG
ahr-config.js already contains the Supabase Project URL and publishable key.
The Apps Script URL is intentionally NOT stored in ahr-config.js; Vercel's server-side
/api/ahur route reads it from AHUR_APPS_SCRIPT_URL and forwards allowed OTP/staff actions.

IMPORTANT
- SQL and Apps Script files do not execute just because they are stored in GitHub.
- The Supabase schema V2 has already been run in the project according to the setup progress.
- After setting the Vercel environment variable, redeploy before testing OTP.
- Verify registration, OTP expiry/resend limits, user roles and RLS before using real data.
