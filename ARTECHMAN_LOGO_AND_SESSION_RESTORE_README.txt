ARTECHMAN EXACT LOGO + PERSISTENT SESSION REFRESH FIX

Replace in the existing Vercel project root:
- index.html
- admin.html
- artechman-logo.png
- artechman-symbol.png

KEEP the existing artechman-chip-white.png file because it is still used as a decorative processor motif in the customer home hero. No change to ahr-shared.js is required; it already creates the Supabase client with persistSession:true and autoRefreshToken:true.

WHAT THIS UPDATE DOES
- Uses the exact circular logo artwork supplied by the user in the customer header and sign-in modal, and in the admin login and sidebar.
- Removes the duplicate company name/tagline beside the full circular logo. The admin sidebar retains only the small OWNER WORKSPACE label.
- Removes the checkerboard background around the circular badge using transparency.
- Shows a branded session-restoration screen while the saved Supabase session is restored, preventing the login screen from flashing on refresh.
- Restores the customer session before loading the service catalogue. A catalogue-load failure no longer prevents session restoration.
- If customer profile details temporarily fail but the Supabase session remains valid, keeps the user signed in with the available account metadata and restarts live inquiry updates.
- Restores the admin session and verifies the owner before showing the admin app. Dashboard data loads after the app is revealed, and ordinary data/network errors no longer automatically sign the owner out.
- Keeps Supabase's existing persisted session behavior; no password or access token is saved manually.

DEPLOY
1. Replace index.html and admin.html in the project root.
2. Upload artechman-logo.png and artechman-symbol.png beside them.
3. Keep artechman-chip-white.png in the root for the customer hero's decorative chip icon.
4. Commit/push and let Vercel deploy.
5. After deployment, hard-refresh each page once (Ctrl+Shift+R). If the browser has no valid stored session, sign in once. Subsequent refreshes should restore the session automatically.

LIMITS
A private/incognito session, cleared browser site data, disabled browser storage, revoked refresh token, or expired session still requires sign-in. The loading screen prevents a login-form flash but does not bypass authentication or owner-role checks.
No database, RLS policy, account or password was changed. Static HTML/JavaScript syntax checks were run; live Supabase/Vercel behavior needs final deployment testing.
