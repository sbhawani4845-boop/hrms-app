/* Offline support: serve the app shell from cache, refresh it in the background. */
var CACHE = "bs-hrms-v6";
var FILES = ["./", "index.html", "css/app.css", "icon.svg", "manifest.webmanifest",
  "js/config.js", "js/engine.js", "js/org.js", "js/attendance.js", "js/payroll.js", "js/docs.js", "js/policy.js", "js/claims.js", "js/views/claims.js", "js/views/home.js", "js/seed.js", "js/store.js", "js/backend.js", "js/auth.js", "js/app.js", "js/tour.js",
  "js/views/setup.js", "js/views/org.js", "js/views/orgchart.js", "js/views/people.js", "js/views/hiring.js", "js/views/attendance.js", "js/views/payroll.js", "js/views/performance.js", "js/views/docs.js", "js/views/me.js", "js/views/access.js"];

self.addEventListener("install", function (e) {
  e.waitUntil(caches.open(CACHE).then(function (c) { return c.addAll(FILES); }).then(function () { return self.skipWaiting(); }));
});
self.addEventListener("activate", function (e) {
  e.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.filter(function (k) { return k !== CACHE; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});
// network first (always fresh when online), cache when offline
self.addEventListener("fetch", function (e) {
  if (e.request.method !== "GET" || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(fetch(e.request).then(function (r) {
    var copy = r.clone(); caches.open(CACHE).then(function (c) { c.put(e.request, copy); }); return r;
  }).catch(function () { return caches.match(e.request, { ignoreSearch: true }); }));
});
