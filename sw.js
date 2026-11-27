// Service worker Segel: hanya untuk "Bagikan ke Segel" (Web Share Target).
// File yang dibagikan dari HP dikirim browser sebagai POST ke ./verifikasi/terima. Situsnya statis,
// jadi POST itu ditangkap di sini, file-nya dititipkan di Cache Storage (tetap di HP, tidak dikirim
// ke server mana pun), lalu halaman Periksa membukanya.
const TITIP = 'segel-bagikan';
// Alamat titipan dihitung dari scope, sama persis dengan yang dibaca halaman Periksa (../segel-dibagikan).
const KUNCI_TITIP = () => new URL('segel-dibagikan', self.registration.scope).href;

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));

self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'POST' || !url.pathname.endsWith('/verifikasi/terima')) return;
  e.respondWith((async () => {
    const f = (await e.request.formData()).get('dok');
    if (f && f.size) {
      const c = await caches.open(TITIP);
      await c.put(KUNCI_TITIP(), new Response(f, { headers: { 'x-nama': encodeURIComponent(f.name || 'dokumen.pdf') } }));
    }
    return Response.redirect(new URL('./?dibagikan=1', url).href, 303);
  })());
});
