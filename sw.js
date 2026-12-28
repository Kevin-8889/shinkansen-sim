const V = 'skd-1'; // 更新遊戲檔案時把數字加一
const F = ['./', 'index.html', 'style.css', 'three.min.js', 'data.js', 'sim.js', 'world.js', 'audio.js', 'game.js', 'icon192.png', 'icon512.png', 'manifest.webmanifest'];
self.addEventListener('install', e => e.waitUntil(caches.open(V).then(c => c.addAll(F)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x.startsWith('skd-') && x !== V).map(x => caches.delete(x)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => { if (e.request.method === 'GET') e.respondWith(caches.match(e.request, { ignoreSearch: true }).then(r => r || fetch(e.request))); });
