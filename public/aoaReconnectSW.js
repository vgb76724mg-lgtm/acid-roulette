// Connection resilience service worker (item 9, JS47): pages are network-first and saved.
// If the server is asleep or unreachable, serve the saved page, which then shows "Waking up the arcade…" and retries.
const CACHE = "aoa-reconnect-v1";
self.addEventListener("install", (e) => { self.skipWaiting(); });
self.addEventListener("activate", (e) => { e.waitUntil(self.clients.claim()); });
self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET" || req.mode !== "navigate") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    try {
      const ctl = new AbortController();
      const t = setTimeout(() => ctl.abort(), 12000);
      const res = await fetch(req, { signal: ctl.signal });
      clearTimeout(t);
      if (res && res.ok) { cache.put(url.pathname, res.clone()); return res; }
      if (res && res.status >= 500) throw new Error("asleep");
      return res;
    } catch (err) {
      const hit = (await cache.match(url.pathname)) || (await cache.match(req));
      if (hit) return hit;
      return new Response('<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><title>Waking up the arcade…</title><body style="margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;background:#0b0918;color:#fff;font:700 20px system-ui;text-align:center"><div><h1 style="color:#ffd54f">Waking up the arcade…</h1><p>Trying again automatically.</p></div><script>setTimeout(function(){location.reload()},3000)</script></body>', { headers: { "Content-Type": "text/html; charset=utf-8" } });
    }
  })());
});
