/* Correctif identité PWA - aucun changement de données ou de logique métier. */
const CACHE='remonte-glpi-pwa-231-definitive-identity-1',FILES=['./index.html','./bulk230.js?v=231-def','./scan220.js?v=231-def','./dashboard210.js?v=231-def','./scanner.js?v=231-def','./bridge.js?v=231-def','./sync.js?v=231-def','./backup.js?v=231-def','./pwa.js?v=231-def','./manifest.webmanifest','./icon-192.png','./icon-512.png'];
const PREFIX='remonte-glpi-pwa-';
self.addEventListener('install',e=>e.waitUntil(caches.open(CACHE).then(c=>c.addAll(FILES.map(a=>new Request(new URL(a,self.registration.scope),{cache:'reload'})))).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith(PREFIX)&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{
 const u=new URL(e.request.url),scope=new URL(self.registration.scope);
 if(e.request.method!=='GET'||u.origin!==scope.origin||!u.pathname.startsWith(scope.pathname))return;
 const manifest=new URL('manifest.webmanifest',scope);
 if(u.pathname===manifest.pathname){
  e.respondWith(fetch(e.request,{cache:'no-cache'}).then(r=>{if(!r.ok)throw Error('Manifest indisponible');return r}).catch(()=>caches.open(CACHE).then(c=>c.match(manifest.href))));
  return;
 }

 if(e.request.mode==='navigate'){e.respondWith(fetch(e.request,{cache:'no-cache'}).catch(()=>caches.open(CACHE).then(c=>c.match('./index.html'))));return}

 e.respondWith(caches.open(CACHE).then(c=>c.match(e.request).then(hit=>hit||fetch(e.request))));
});
