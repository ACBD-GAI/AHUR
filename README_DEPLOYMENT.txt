AHUR — SINGLE OWNER ROOT DEPLOYMENT PATCH
=========================================

WHAT YOUR BROWSER RESULTS PROVED
--------------------------------
Your production site served /admin.html with a JavaScript string length of 112,857
and /ahr-shared.js with a length of 9,438. These are not the new single-owner
files prepared for this patch. The correct files in this package are substantially
smaller and contain no reference to public.technician_profiles.

The earlier package ZIP had a top-level AHUR_Single_Owner_Rebuild/ folder. If that
folder was uploaded into GitHub as a nested folder instead of replacing the files at
the repository root, Vercel would keep serving the old root /admin.html and
/ahr-shared.js. That is consistent with your browser test.

DEPLOYMENT FILES — PUT THESE AT THE VERCEL PROJECT ROOT
------------------------------------------------------
admin.html       (53,823 bytes)
index.html       (60,021 bytes)
ahr-shared.js    (5,080 bytes)
ahr-config.js    (418 bytes)
api/ahur.js      (4,151 bytes; keep inside the api folder)
technician.html  (710 bytes; retired-page redirect only)

The ZIP in this patch is FLAT: admin.html, index.html, ahr-shared.js, and
ahr-config.js are at the ZIP root. api/ahur.js is inside api/.

GITHUB / VERCEL STEPS
---------------------
1. Back up the current GitHub repository.
2. Open the actual repository folder configured as Vercel's Root Directory.
3. Upload and REPLACE the files listed above at that folder's root. Do not create
   another nested AHUR_Single_Owner_Rebuild folder.
4. Keep api/ahur.js in the api subfolder. Do not move it to the root.
5. Commit the changes to the branch connected to Vercel.
6. In Vercel, confirm the deployment was triggered by that commit and is marked
   Ready. Confirm the project's Root Directory is the folder containing index.html
   and api/ahur.js.
7. Open https://ahur.vercel.app/admin.html and hard-refresh (Ctrl+Shift+R).
8. Open browser DevTools > Console and run the contents of AHUR_DEPLOY_CHECK.js.

EXPECTED CHECK
--------------
For /admin.html, /ahr-shared.js, and /index.html:
- HTTP status must be 200.
- containsRetiredTableName must be false.
- Byte sizes should match the values above.

If the check still returns true, or the old sizes, Vercel is still deploying a
folder/branch/project that contains the old files. Do not change Supabase grants.

IMPORTANT
---------
Do NOT grant SELECT/INSERT/UPDATE on public.technician_profiles. These are
intentionally false in the single-owner design. Do NOT rerun the database reset
or migration to address stale frontend files. This patch changes deployment files,
not your Supabase data or owner account.
