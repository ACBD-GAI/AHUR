/* Public browser configuration. Never place the Supabase service_role key here. */
(() => {
  const origin = window.location.origin;
  window.AHUR_CONFIG = {
    supabaseUrl: "https://obabbjtvulwnkvvsfhym.supabase.co",
    supabaseAnonKey: "sb_publishable_DF9ydC6IfGiQn9OM5QFrNA_vsv2mtmO",
    appsScriptProxyUrl: "/api/ahur",
    customerPortalUrl: origin + "/",
    adminPortalUrl: origin + "/admin.html"
  };
})();