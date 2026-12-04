ARTECHMAN LOGO ALIGNMENT FIX

FILES TO DEPLOY
- index.html
- admin.html
- artechman-logo.png
- artechman-symbol.png

WHAT WAS FIXED
- Rebuilt artechman-logo.png from the supplied circular logo artwork.
- Removed the checkerboard/outer padding from the source and added balanced transparent padding around the complete circle so it no longer touches or gets clipped by the image edges.
- Set logo image slots in the customer header, customer sign-in, customer session-restoration screen, admin login, admin sidebar, and admin session-restoration screen to use centered contain sizing.
- Removed conflicting image sizing, border, and container rules from the final logo presentation layer.
- Updated the browser-tab icon to artechman-symbol.png.

DEPLOYMENT
1. Replace index.html and admin.html in the root of the same GitHub/Vercel project.
2. Upload artechman-logo.png and artechman-symbol.png beside the HTML files.
3. Keep existing ahr-config.js, ahr-shared.js, api/ahur.js, Code.gs, Supabase settings, and other assets unchanged.
4. Deploy through Vercel.
5. After deployment, hard-refresh with Ctrl+Shift+R once to clear cached logo files.

The existing page JavaScript and backend calls were not intentionally changed.
