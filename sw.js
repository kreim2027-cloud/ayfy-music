var CACHE = 'ayfy-v4';
var SHELL = ['./', './index.html', './manifest.webmanifest'];

self.addEventListener('install', function (e) {
    self.skipWaiting();
    e.waitUntil(caches.open(CACHE).then(function (c) { return c.addAll(SHELL).catch(function () {}); }));
});

self.addEventListener('activate', function (e) {
    e.waitUntil(
        caches.keys().then(function (keys) {
            return Promise.all(keys.map(function (k) { return k === CACHE ? null : caches.delete(k); }));
        }).then(function () { return self.clients.claim(); })
        .then(function () {
            // a new version took over: reload open pages once so they run the new shell
            return self.clients.matchAll({ type: 'window' });
        })
        .then(function (list) {
            (list || []).forEach(function (c) {
                try { if ('navigate' in c && c.visibilityState === 'visible' && c.url.indexOf(self.location.origin) === 0) c.navigate(c.url); } catch (e) {}
            });
        })
    );
});

self.addEventListener('fetch', function (e) {
    var req = e.request;
    if (req.method !== 'GET') return;
    var url = new URL(req.url);
    if (url.origin !== self.location.origin) return; // audius api/audio: straight to network

    // the app shell always comes from the network when it can, so a new
    // version is never hidden behind a stale cached page
    if (req.mode === 'navigate') {
        e.respondWith(
            fetch(req, { cache: 'no-store' }).then(function (res) {
                if (res && res.ok) {
                    var copy = res.clone();
                    caches.open(CACHE).then(function (c) { c.put('./index.html', copy); });
                }
                return res;
            }).catch(function () {
                return caches.match('./index.html').then(function (hit) {
                    return hit || caches.match('./');
                });
            })
        );
        return;
    }

    e.respondWith(
        caches.match(req).then(function (hit) {
            if (hit) return hit;
            return fetch(req).then(function (res) {
                if (res && res.ok && res.type === 'basic') {
                    var copy = res.clone();
                    caches.open(CACHE).then(function (c) { c.put(req, copy); });
                }
                return res;
            });
        })
    );
});
