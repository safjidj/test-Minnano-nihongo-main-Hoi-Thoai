const C = 'sakura-v12', F = ['./', 'index.html', 'vocab.txt', 'giaotiep.txt', 'kanji.txt', 'hoithoai.html', 'hoithoai.txt', 'manifest.webmanifest', 'icon-180.png', 'icon-512.png'];
self.addEventListener('install', e => { e.waitUntil(caches.open(C).then(c => c.addAll(F))); self.skipWaiting(); });
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(n => n !== C).map(n => caches.delete(n)))).then(() => clients.claim())));
// Luôn hỏi lại máy chủ (cache: 'no-cache') để iPhone không giữ bản cũ; chỉ dùng bản lưu khi mất mạng
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.pathname.startsWith('/api/')) return;
  const q = u.origin === location.origin ? new Request(e.request.url, {cache: 'no-cache'}) : e.request;
  e.respondWith(fetch(q).then(r => { if (r.ok) { const x = r.clone(); caches.open(C).then(c => c.put(e.request, x)); } return r; }).catch(() => caches.match(e.request)));
});
