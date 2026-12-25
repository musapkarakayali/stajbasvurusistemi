// Basit PWA servis çalışanı. Kişisel veri içeren yanıtlar (API, dosyalar, sayfalar) önbelleğe ALINMAZ;
// yalnızca statik varlıklar önbelleklenir ve çevrimdışıyken kısa bir uyarı sayfası gösterilir.
const CACHE = "akilli-staj-v1";
const OFFLINE = "<!doctype html><html lang=tr><meta charset=utf-8><meta name=viewport content='width=device-width'><title>Çevrimdışı</title><body style='font-family:system-ui;display:grid;place-items:center;height:100vh;margin:0;background:#f8fafc;color:#334155'><div style='text-align:center'><h1 style='font-size:20px'>İnternet bağlantısı yok</h1><p>Bağlantı geldiğinde sayfayı yenileyiniz.</p></div>";

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(["/icon.svg", "/manifest.webmanifest"])));
  self.skipWaiting();
});

self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))));
  self.clients.claim();
});

self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || url.origin !== location.origin) return;
  if (url.pathname.startsWith("/_next/static/") || url.pathname === "/icon.svg") {
    e.respondWith(caches.match(e.request).then((hit) => hit || fetch(e.request).then((res) => { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(e.request, copy)); return res; })));
    return;
  }
  if (e.request.mode === "navigate") {
    e.respondWith(fetch(e.request).catch(() => new Response(OFFLINE, { headers: { "Content-Type": "text/html; charset=utf-8" } })));
  }
});

self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  e.waitUntil(self.clients.openWindow("/bildirimler"));
});
