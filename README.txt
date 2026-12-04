ARTECHMAN — LIVE MESSAGES + BRANDING UPDATE

WHAT THIS UPDATE DOES
1. Adds Supabase Realtime listeners to the Admin Portal and Customer Portal. New messages appear in an open inquiry conversation without manually refreshing the page.
2. Adds a 5-second automatic polling fallback for an open conversation. This still updates messages if the Realtime publication is not enabled or the socket disconnects.
3. Keeps the conversation open after sending a message, clears the message box, and displays the newly sent message.
4. Automatically refreshes customer inquiry status/schedule when the Admin changes the request (through Realtime, with a slower fallback list refresh).
5. Replaces the displayed inquiry number prefix with ARTECHMAN (for example, ARTECHMAN-2026-00001). The underlying database request_no and UUID are not modified.
6. Changes the displayed admin role label to “ARTECHMAN Owner” in the top bar and sidebar. It does not change the owner profile in Supabase.
7. Changes Admin CSV export filenames to artechman-*.csv.
8. Makes the ARTECHMAN logo/header in index.html a home link. Clicking it returns to the customer home view.

FILES TO DEPLOY
- index.html
- admin.html
- ahr-shared.js
- artechman-symbol.png
- artechman-chip-white.png

KEEP THESE EXISTING FILES / ROUTES
- ahr-config.js (do not replace your Supabase URL or publishable key)
- api/ahur.js and the current Vercel API folder
- Apps Script deployment and its Script Properties
- the existing Supabase schema and RLS policies

IMPORTANT: ENABLE SUPABASE REALTIME
1. Open Supabase Dashboard → SQL Editor.
2. Run ARTECHMAN_ENABLE_REALTIME.sql.
3. The verification query should list service_requests, request_messages, quotes, and payments.
4. Do not disable RLS or grant public access to make Realtime work. The existing RLS policies still control which rows each signed-in customer or owner may receive.

DEPLOYMENT
1. Back up the current GitHub/Vercel files.
2. Replace the five deployment files listed above in the project root. Keep the `api` folder structure unchanged.
3. Run the Realtime SQL in Supabase.
4. Commit/push and wait for Vercel deployment to finish.
5. Hard-refresh both browser pages once to load the new scripts (Ctrl+Shift+R). After that, new messages should update automatically while a conversation is open.

TEST
1. Open the customer portal in one browser/profile and sign in as a customer.
2. Open Admin Portal in a second browser/profile and sign in as the owner.
3. Open the same inquiry conversation in both portals.
4. Send a message from the customer. It should appear in Admin without refreshing. Send a reply from Admin; it should appear in the customer thread without refreshing.
5. Close and reopen the inquiry to confirm the full message history is still present.

REALTIME VS FALLBACK
- Supabase Realtime is the near-instant path and requires the publication SQL above.
- The fallback checks the open conversation every 5 seconds, so a new message should still show automatically if Realtime is unavailable.
- If the two pages are not open to the same inquiry, opening that inquiry loads the latest messages directly from Supabase.

SCOPE / SAFETY
- No table data is cleared.
- No RLS policy is disabled or weakened.
- No user/admin accounts are changed.
- No staff/technician functionality is added.
- The browser still uses the existing internal window.AHUR JavaScript client namespace and `ahr-*.js` / `api/ahur.js` paths strictly for backward compatibility; those are implementation identifiers, not user-facing business branding. The visible business label and displayed inquiry numbers use ARTECHMAN.

VALIDATION
JavaScript syntax was checked for index.html, admin.html, and ahr-shared.js. This package has not been deployed to Vercel or tested against your live Supabase instance in this session.
