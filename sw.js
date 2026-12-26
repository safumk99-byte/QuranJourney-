const CACHE_NAME='quran-journey-v128';
const FILES=['./','./index.html','./style.css','./app.js','./photo.js','./manifest.json','./icon.svg','./report.html','./report.js','./students.html','./students.js','./monthly-report-pdf.js','./targets.html','./targets.js','./character-points.html','./character-points.js','./attendance.html','./discipline.html','./discipline.js','./attendance.js','./swalath.html','./swalath.js','./student.html','./student.js','./challenge.html','./challenge.js','./parent.html','./parent.js','./parent-progress.html','./parent-targets.html','./examination-history.html','./monthly-character-points.html','./daily-assessment-history.html','./parent-pages.js','./notifications.html','./notifications.js','./notification-center.html','./notification-center.js','./exam.html','./exam.js','./quran.html','./quran.js','./mushaf-renderer.js','./data/mushaf-madani-1405-page-map.json','./data/quran-uthmani.json','./login.html','./nav.js','./theme.js','./config.js','./auth.js'];
self.addEventListener('install',event=>event.waitUntil(caches.open(CACHE_NAME).then(cache=>cache.addAll(FILES)).then(()=>self.skipWaiting())));
self.addEventListener('activate',event=>event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(key=>key.startsWith('quran-journey-')&&key!==CACHE_NAME&&!key.startsWith('quran-journey-mushaf-')).map(key=>caches.delete(key)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',event=>{
  if(event.request.method!=='GET')return;
  const url=new URL(event.request.url);
  if(url.origin!==location.origin)return;
  const dynamic=event.request.mode==='navigate'||['script','style'].includes(event.request.destination)||/\.(html|js|css)$/.test(url.pathname);
  if(dynamic){
    event.respondWith(fetch(event.request).then(response=>{
      if(response.ok){const copy=response.clone();caches.open(CACHE_NAME).then(cache=>cache.put(event.request,copy));}
      return response;
    }).catch(()=>caches.match(event.request).then(cached=>cached||caches.match('./index.html'))));
    return;
  }
  event.respondWith(caches.match(event.request).then(cached=>cached||fetch(event.request).then(response=>{
    if(response.ok){const copy=response.clone();caches.open(CACHE_NAME).then(cache=>cache.put(event.request,copy));}
    return response;
  })));
});