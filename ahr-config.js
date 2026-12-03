/* Arman's Home Utility Repair — public browser configuration.
   The Supabase publishable key is intended for browser use with RLS enabled.
   NEVER place a Supabase secret/service_role key in this file.
   The Apps Script deployment URL is stored as a Vercel Environment Variable,
   not in browser code. Browser calls go through the same-origin /api/ahur route.
*/
(() => {
  const origin = window.location.origin;
  window.AHUR_CONFIG = {
    supabaseUrl: "https://obabbjtvulwnkvvsfhym.supabase.co",
    supabaseAnonKey: "sb_publishable_DF9ydC6IfGiQn9OM5QFrNA_vsv2mtmO",
    appsScriptProxyUrl: "/api/ahur",
    customerPortalUrl: origin + "/",
    adminPortalUrl: origin + "/admin.html",
    technicianPortalUrl: origin + "/technician.html"
  };
})();
