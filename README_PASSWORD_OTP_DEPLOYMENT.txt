ARTECHMAN — EMAIL OTP PASSWORD CHANGE / RECOVERY

WHAT IS INCLUDED
- index.html: Customer profile has a Back to Home button and Change Password using email OTP. Customer login has Forgot password.
- admin.html: Owner dashboard has Change password. Owner login has Forgot password.
- api/ahur.js: Vercel same-origin proxy allow-list includes sendPasswordOtp and resetPasswordWithOtp.
- Code.gs / ARTECHMAN_Apps_Script_Code.gs: Server-side OTP issue and verification, then secure Supabase Auth Admin password update.
- ahr-config.js and ahr-shared.js: Current shared browser client/configuration.
- artechman-chip-white.png and artechman-symbol.png: Existing ARTECHMAN logo assets.

DEPLOY TO GITHUB / VERCEL
1. Back up the current repository.
2. Replace root index.html and admin.html with the supplied versions.
3. Replace api/ahur.js using the exact api/ folder path.
4. Keep ahr-config.js and ahr-shared.js at the project root. The versions in this package are included for deployment consistency.
5. Keep artechman-chip-white.png and artechman-symbol.png in the root folder.
6. Push the changes and redeploy Vercel.

UPDATE GOOGLE APPS SCRIPT
1. Open the existing ARTECHMAN customer OTP Apps Script project.
2. Replace Code.gs with the included Code.gs file.
3. Keep existing Script Properties: SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, OTP_HMAC_SECRET. APP_NAME is optional.
4. Save, then Deploy > Manage deployments > Edit the existing Web App deployment > select New version > Deploy.
5. Keep execution as Me and access as Anyone, as required by the existing same-origin Vercel proxy.
6. Keep Vercel environment variable AHUR_APPS_SCRIPT_URL pointed at the existing Apps Script /exec URL. No new environment variable is required.

HOW IT WORKS
- Both portals provide a Forgot password link at login.
- Signed-in customers use Profile > Change password. The owner uses the top-bar Change password button.
- The user requests a six-digit email OTP, enters the code and a new password (minimum 8 characters).
- OTP records are stored hashed in public.email_otp_challenges with purpose='password_reset'. Codes expire after 10 minutes, are rate-limited, lock after 6 incorrect attempts, and are consumed after a successful password update.
- Apps Script uses the server-only Supabase service_role key to update the Auth user. No service-role key or Auth Admin privilege is placed in browser JavaScript.
- For privacy, sendPasswordOtp returns the same message whether or not the email exists.
- After a signed-in password change, the portal signs out the account so the new password is used on the next login.

DATABASE REQUIREMENTS
The existing V2 schema supports purpose='password_reset' in email_otp_challenges. The existing single-owner migration adds verification_token_hash, consumed_at, and locked_until. No additional SQL is required if the V2 schema and single-owner migration have already been applied. The Apps Script service role must be able to access public.email_otp_challenges and public.profile_private.

TEST CHECKLIST
1. From index.html, use Forgot password for an existing customer account. Confirm the ARTECHMAN OTP email arrives, enter it with a new password, and test sign-in.
2. While signed in as customer, open Profile, test Back to Home, then test Change password.
3. From admin.html while signed out, test Forgot password for the owner account.
4. Sign in as owner and test the top-bar Change password action.
5. Confirm that expired, incorrect, and already-used OTPs cannot update the password.

SECURITY
- Do not put SUPABASE_SERVICE_ROLE_KEY in ahr-config.js, HTML, or browser JavaScript.
- Keep OTP expiry, attempt limits, hashing, and one-time consumption intact.
- This package does not deploy itself. Deploy Vercel and a new Apps Script version as described above.
