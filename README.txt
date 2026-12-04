ARMAN'S HOME UTILITY REPAIR — SIMPLE ADMIN / TECHNICIAN ACCESS

WHAT THIS SETUP DOES
- Creates a dedicated public.admins table. It has user_id, email, full_name, is_active, created_at, created_by and notes.
- Lets an owner add an existing Supabase Auth account to admins by inserting only its email in Table Editor. A trigger resolves user_id and full_name.
- Continues using public.technician_profiles as the technician table because the Technician Portal, assignments and existing database policies already use it.
- Adds/uses Admin > Technicians > Add Technician in admin.html.
- Keeps all login passwords inside Supabase Auth. Never store passwords in admins/technician_profiles or SQL.

FILES
- AHUR_Admin_Technician_Tables_Migration.sql: run once in Supabase SQL Editor after schema V2.
- admin.html: replace repository-root admin.html.
- ahr-shared.js: replace repository-root ahr-shared.js.
- AHUR_Apps_Script_Code.gs: replace Code.gs in the existing Apps Script project, Save, then Deploy > Manage deployments > Edit > New version > Deploy. Keep the existing Script Properties and /exec URL.

INSTALL ORDER
1. Run AHUR_Admin_Technician_Tables_Migration.sql ONCE in Supabase SQL Editor. Do not rerun schema V2.
2. Open Table Editor > admins. The migration backfills any existing admin/dispatcher/finance/support roles from user_roles. If your account already had admin/dispatcher role, it should appear.
3. If the admins table is empty: first create the owner's email/password in Supabase Authentication > Users. Then open Table Editor > admins > Insert row and enter the existing Auth email. The trigger fills user_id and full_name. Do not type a password in this table.
4. Replace root admin.html and root ahr-shared.js in GitHub. Upload file contents to the repository root; do not upload this folder as a subfolder.
5. Replace Apps Script Code.gs with AHUR_Apps_Script_Code.gs, Save, then deploy a new version of the existing Web App deployment. Keep all current Script Properties and the same /exec URL.
6. Wait for Vercel Production deployment to complete.
7. Sign in to /admin.html with the account whose email is listed in public.admins.
8. Open Technicians > Add technician. Enter full name, contact number, email and specialization. The backend creates the Auth account and technician_profiles record, then sends a password-setup email.

NORMAL ACCOUNT MANAGEMENT
- Admin access: add/remove the email's row in public.admins. Set is_active=false to suspend Admin access without deleting the login.
- Technician access: use Admin > Technicians > Add Technician. The table is public.technician_profiles. Existing profile details are in public.profiles / profile_private.
- Passwords are always managed by Supabase Auth. Do not add password columns to any public table.

SECURITY
- Never put the Supabase service-role key in HTML, JavaScript, GitHub or client-accessible Vercel variables.
- Keep SUPABASE_SERVICE_ROLE_KEY in Apps Script Script Properties only.
- The Admin > Add Technician action requires a signed-in account whose user_id exists in public.admins and is_active=true.
