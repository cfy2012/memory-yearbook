const CACHE = 'yearbook-v19';

// 首屏必需的静态资源（新增文件请同步加到这里）
const PRECACHE_URLS = [
  './',
  'index.php',
  'manifest.json',
  'assets/css/app.css?v=2.13',
  'assets/lib/lucide.min.js',
  'assets/img/icon-192.png',
  'assets/img/icon-512.png',
  'assets/js/core.js?v=2.13',
  'assets/js/views.js?v=2.13',
  'assets/js/social.js?v=2.13',
  'assets/js/player.js?v=2.13',
  'assets/js/pwa.js?v=2.13',
  'assets/js/boot.js?v=2.13'
];

self.addEventListener('install', e => {
  e.waitUntil(
    caches.open(CACHE).then(cache => cache.addAll(PRECACHE_URLS)).catch(() => {})
  );
  self.skipWaiting();
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
  );
  self.clients.claim();
});

self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  const url = new URL(e.request.url);
  if (url.origin !== self.location.origin) return;
  // 接口永远不走缓存；公众号页面（含 AJAX）实时取，避免新文章被旧页面盖住
  if (url.pathname.includes('api.php') || url.pathname.includes('gzh.php')) return;

  const staticPatterns = ['/assets/', '/music/', 'manifest.json'];
  const isStatic = staticPatterns.some(p => url.pathname.includes(p)) ||
                   /\.(js|css|png|jpg|jpeg|gif|svg|webp|mp3|ogg|ico|woff2?)$/i.test(url.pathname);

  if (isStatic) {
    e.respondWith(
      caches.match(e.request).then(cached => {
        if (cached) return cached;
        return fetch(e.request).then(res => {
          if (res.status === 200 && res.type === 'basic') {
            const clone = res.clone();
            caches.open(CACHE).then(c => c.put(e.request, clone));
          }
          return res;
        }).catch(() => cached);
      })
    );
    return;
  }

  // HTML：先给缓存，再后台更新
  e.respondWith(
    caches.match(e.request).then(cached => {
      const fetchPromise = fetch(e.request).then(res => {
        if (res.status === 200) {
          const clone = res.clone();
          caches.open(CACHE).then(c => c.put(e.request, clone));
        }
        return res;
      }).catch(() => cached);
      return cached || fetchPromise;
    })
  );
});
