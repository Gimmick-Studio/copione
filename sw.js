const V='definidraft-v24';
const CORE=['./','./qrcode.js','./docx.js','./lang/en.js','./lang/es.js','./lang/fr.js','./lang/de.js','./lang/pt.js','./privacy','./manifest.webmanifest','./icon-192.png','./icon-512.png','./icon-maskable.png'];
self.addEventListener('install',e=>{e.waitUntil(caches.open(V).then(c=>c.addAll(CORE)).then(()=>self.skipWaiting()))});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k!==V).map(k=>caches.delete(k)))).then(()=>self.clients.claim()))});
self.addEventListener('fetch',e=>{
  const r=e.request; if(r.method!=='GET')return;
  const u=new URL(r.url);
  if(u.origin===location.origin&&u.pathname.startsWith('/api/'))return; // sempre dalla rete
  if(u.origin===location.origin){
    // rete prima per la pagina (aggiornamenti), cache se offline
    // Cloudflare rimanda index.html e privacy.html agli indirizzi senza estensione: in cache vanno solo quelli
    if(r.mode==='navigate'){const k=u.pathname.includes('privacy')?'./privacy':'./';e.respondWith(fetch(r).then(res=>{if(res.ok&&!res.redirected){const c=res.clone();caches.open(V).then(x=>x.put(k,c))}return res}).catch(()=>caches.match(k)));return}
    e.respondWith(caches.match(r).then(h=>h||fetch(r).then(res=>{const c=res.clone();caches.open(V).then(x=>x.put(r,c));return res})));return;
  }
  if(/fonts\.(googleapis|gstatic)\.com$/.test(u.hostname)){
    e.respondWith(caches.match(r).then(h=>h||fetch(r).then(res=>{const c=res.clone();caches.open(V).then(x=>x.put(r,c));return res})));
  }
});
