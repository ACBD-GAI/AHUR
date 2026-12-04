ARTECHMAN MOBILE LAYOUT UPDATE

FILES
- index.html: customer portal with mobile-specific layout overrides.
- admin.html: owner portal with mobile-specific layout overrides.
- Existing logo PNG assets are included unchanged because this update is for mobile layout only.

DEPLOYMENT
1. Back up the current GitHub repository.
2. Replace index.html and admin.html in the project root with the files in this package.
3. Do not remove or rename api/, ahr-config.js, ahr-shared.js, or the existing ARTECHMAN PNG logo files.
4. Commit and push, then wait for Vercel Production deployment to complete.
5. Open both pages on a phone and hard-refresh once (or clear the browser cache).

MOBILE CUSTOMER PORTAL
- Larger text, labels, buttons and form controls.
- Two-column services on common phone widths, one column on very narrow phones.
- Readable stats and request cards.
- Fixed bottom navigation with safe-area spacing.
- Mobile-friendly profile, auth, password and inquiry/message overlays.
- Inputs use 16px text to avoid automatic zoom on iOS.

MOBILE OWNER PORTAL
- Off-canvas sidebar with a dimmed backdrop and larger navigation targets.
- Two-row topbar keeps Change password and Sign out visible.
- Larger dashboard cards and mobile-friendly filters.
- Tables stay horizontally swipeable so every action column remains accessible.
- Modal forms, inquiry editing, quote, service and payment forms stack vertically.

DESKTOP
All new CSS is scoped to max-width:760px (plus narrower phone breakpoints). Desktop styling above 760px is unchanged.

VALIDATION
The update appends CSS only; inline JavaScript and backend calls are preserved byte-for-byte. CSS rendering still needs visual confirmation on actual phones after deployment.
