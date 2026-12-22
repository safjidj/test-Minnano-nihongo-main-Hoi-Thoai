const C = 'sakura-v16', F = ['./', 'index.html', 'vocab.txt', 'giaotiep.txt', 'kanji.txt', 'hoithoai.html', 'hoithoai.txt', 'ghep.html', 'manifest.webmanifest', 'icon-180.png', 'icon-512.png'];
self.addEventListener('install', e => { e.waitUntil(caches.open(C).then(c => c.addAll(F))); self.skipWaiting(); });
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(n => n !== C).map(n => caches.delete(n)))).then(() => clients.claim())));
// Trình duyệt không chấp nhận phản hồi "đã chuyển hướng" cho một lần mở trang; Cloudflare chuyển /x.html thành /x nên phải làm sạch
const clean = r => r && r.redirected ? r.blob().then(b => new Response(b, {status: r.status, statusText: r.statusText, headers: r.headers})) : r;
const hit = async (req, u) => {
  let m = await caches.match(req);
  if (!m && req.mode === 'navigate') m = await caches.match(u.pathname === '/' ? './' : u.pathname.replace(/^\//, '').replace(/\.html$/, '') + '.html');
  return clean(m);
};
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.pathname.startsWith('/api/')) return;
  // Mở trang (navigate): giữ nguyên request gốc. Các tệp con của cùng trang thì luôn hỏi lại máy chủ để iPhone không giữ bản cũ.
  const q = e.request.mode !== 'navigate' && u.origin === location.origin ? new Request(e.request.url, {cache: 'no-cache'}) : e.request;
  e.respondWith(fetch(q).then(r => { if (r.ok) { const x = r.clone(); caches.open(C).then(c => c.put(e.request, x)); } return r; }).catch(() => hit(e.request, u).then(m => m || Response.error())));
});
