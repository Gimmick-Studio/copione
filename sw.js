// il sito si è spostato su definidraft.pages.dev: svuota la vecchia copia e lascia passare tutto alla rete
self.addEventListener('install',()=>self.skipWaiting());
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(ks=>Promise.all(ks.map(k=>caches.delete(k)))).then(()=>self.registration.unregister())));
