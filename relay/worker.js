// =========================================================
// Relay for attendance machines (Cloudflare Worker, free plan is enough).
// Machines post to  http(s)://<your-domain>/iclock/...  (fixed path, often plain HTTP).
// This forwards to the Supabase function  <FUNCTION_URL>/...
//
// Setup: Cloudflare → Workers → Create → paste this file → Settings → Variables:
//   FUNCTION_URL = https://<project-ref>.supabase.co/functions/v1/iclock
// Add a custom domain (e.g. punch.yourcompany.in) and turn OFF "Always Use HTTPS"
// for it if your machines only speak HTTP. Then on each machine set
// Server address = punch.yourcompany.in, port 80 (or 443), Cloud/ADMS = on.
// On AWS later, API Gateway + Lambda replaces both this relay and the function.
// =========================================================
export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (!url.pathname.startsWith("/iclock/")) return new Response("Not found", { status: 404 });
    const target = env.FUNCTION_URL.replace(/\/$/, "") + url.pathname.replace(/^\/iclock/, "") + url.search;
    const init = { method: request.method, headers: { "content-type": request.headers.get("content-type") || "text/plain" } };
    if (request.method !== "GET" && request.method !== "HEAD") init.body = await request.text();
    const res = await fetch(target, init);
    return new Response(await res.text(), { status: res.status, headers: { "content-type": "text/plain" } });
  }
};
