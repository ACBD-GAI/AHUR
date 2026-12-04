ARTECHMAN WHITE CIRCULAR LOGO UPDATE

This update changes only the logo presentation in the two existing portals and replaces the logo image assets.

DESIGN
- White circular badge background
- Green double-ring border
- Dark green microchip emblem
- ARTECHMAN wordmark
- PRESTIGE ELECTRONIC SOLUTION tagline
- Transparent area outside the circular badge

FILES TO DEPLOY
- index.html
- admin.html
- artechman-logo.png
- artechman-symbol.png

DEPLOYMENT
1. Replace index.html and admin.html in the Vercel project's root.
2. Upload the new artechman-logo.png and artechman-symbol.png beside them (same root folder).
3. Commit and deploy to Vercel.
4. After deployment, open both pages and press Ctrl+Shift+R once to bypass the browser cache.

CACHE BUSTING
Both HTML files reference the logo files with ?v=white-green-20261204 so browsers fetch the updated artwork.

SCOPE
- The existing HTML application logic and Supabase calls were not intentionally modified.
- Only logo image URLs and logo wrapper presentation CSS were changed.
- The homepage decorative chip illustration is unchanged.

VALIDATION
- Both HTML files were parsed.
- All inline JavaScript blocks passed node --check.
- The logo image has transparent outer corners and a white circular field with a green double-ring.

No changes were deployed to Vercel from this session.
