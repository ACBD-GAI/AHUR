ARMAN'S HOME UTILITY REPAIR — GITHUB / VERCEL FOLDER

UPLOAD THE CONTENTS OF THIS FOLDER TO THE ROOT OF ONE GITHUB REPOSITORY.
Do not upload only the ZIP file. Extract it first, then upload the contents.

PUBLIC WEBSITE FILES
- index.html       Customer website: https://YOUR_VERCEL_DOMAIN/
- admin.html       Admin website: https://YOUR_VERCEL_DOMAIN/admin.html
- technician.html  Technician portal: https://YOUR_VERCEL_DOMAIN/technician.html
- ahr-config.js    Shared public project configuration (fill in values later)
- ahr-shared.js    Shared Supabase / Apps Script helper

KEEP THESE FILE NAMES EXACTLY AS WRITTEN, INCLUDING LOWERCASE:
ahr-config.js
ahr-shared.js
All three HTML pages load those exact paths from the same folder. Do not rename to AHR-CONFIG.js or AHR-SHARED.js.

SETUP-ONLY FILES
The setup/ folder contains:
- armans_home_utility_repair_schema_v2.sql — run manually in Supabase SQL Editor
- AHUR_Apps_Script_Code.gs — paste manually into Google Apps Script
The .vercelignore file prevents the setup folder and this README from being published by Vercel. They remain in the GitHub repository.

NEXT STEPS AFTER UPLOADING
1. Create a NEW Supabase project for Arman's Home Utility Repair.
2. Run setup/armans_home_utility_repair_schema_v2.sql in Supabase SQL Editor.
3. Deploy setup/AHUR_Apps_Script_Code.gs as an Apps Script Web App; configure Script Properties using the integration guide from the original package.
4. Edit ahr-config.js and fill in:
   - supabaseUrl
   - supabaseAnonKey (publishable/anon key only; NEVER service_role/secret key)
   - appsScriptUrl
   - customerPortalUrl = https://YOUR_VERCEL_DOMAIN/
   - adminPortalUrl = https://YOUR_VERCEL_DOMAIN/admin.html
   - technicianPortalUrl = https://YOUR_VERCEL_DOMAIN/technician.html
5. Replace YOUR_VERCEL_DOMAIN with the actual HTTPS Vercel domain.
6. Commit changes. Vercel should redeploy automatically.

IMPORTANT
- SQL and Apps Script files do not run just because they are in GitHub.
- Never put Supabase service_role/secret keys in a browser file or share them in chat.
- Create the first admin role only through the trusted SQL step in the full setup guide.
- Test RLS and all three roles before using real customer data.
