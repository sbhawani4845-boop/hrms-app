/* =========================================================
   App settings. This file is the only place that knows about
   the outside world, so the HRMS repo stands on its own.
   ========================================================= */
window.HR = window.HR || {};
HR.config = {
  // Where the logo links back to: the Business Solution website.
  // Leave empty and the logo is not a link.
  // Example: "https://your-name.github.io/business-solution/"
  websiteUrl: "",

  // Live database (Supabase → Project Settings → API).
  // Both values are meant to be public; the database's access rules protect the data.
  // NEVER put the service_role key here.
  // While these are empty (as now), the app runs on this computer only: your company is
  // saved in this browser, with Export / Import backup. Fill them in when you go live.
  supabaseUrl: "",
  supabaseAnonKey: ""
};
