/* Arman's Home Utility Repair — public browser configuration.
   Supabase publishable key is designed for browser use with RLS enabled.
   NEVER place a Supabase secret/service_role key in this file.
   Add the deployed Apps Script /exec URL after deploying the Apps Script backend.
*/
(() => {
  const origin = window.location.origin;
  window.AHUR_CONFIG = {
    supabaseUrl: "https://obabbjtvulwnkvvsfhym.supabase.co",
    supabaseAnonKey: "sb_publishable_DF9ydC6IfGiQn9OM5QFrNA_vsv2mtmO",
    appsScriptUrl: "", // Fill after deploying AHUR_Apps_Script_Code.gs
    customerPortalUrl: origin + "/",
    adminPortalUrl: origin + "/admin.html",
    technicianPortalUrl: origin + "/technician.html"
  };
})();
