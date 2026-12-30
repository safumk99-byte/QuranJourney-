const CACHE_NAME='quran-journey-v143';
const FILES=['./','./index.html','./style.css','./journey-tracker.js','./app.js','./photo.js','./manifest.json','./parent-manifest.json','./parent-app.html','./icon.svg','./report.html','./report.js','./students.html','./students.js','./monthly-report-pdf.js','./targets.html','./targets.js','./character-points.html','./character-points.js','./attendance.html','./discipline.html','./discipline.js','./attendance.js','./daily-worship.html','./daily-worship.js','./swalath.html','./swalath.js','./student.html','./student.js','./challenge.html','./challenge.js','./parent.html','./parent.js','./parent-progress.html','./parent-targets.html','./examination-history.html','./monthly-character-points.html','./daily-assessment-history.html','./parent-pages.js','./notifications.html','./notifications.js','./notification-center.html','./notification-center.js','./exam.html','./exam.js','./quran.html','./quran.js','./mushaf-renderer.js','./data/mushaf-madani-1405-page-map.json','./data/quran-uthmani.json','./login.html','./nav.js','./theme.js','./config.js','./auth.js'];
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
self.addEventListener('push',event=>{let data={};try{data=event.data?event.data.json():{}}catch(_){data={body:event.data?.text()||''}}const title=String(data.title||'Quran Journey');const count=Number.isFinite(Number(data.badgeCount))?Math.max(0,Number(data.badgeCount)):null;const options={body:String(data.body||''),icon:'./icon.svg',badge:'./icon.svg',data:{url:data.url||'./notification-center.html'},tag:data.tag||'quran-journey-update'};event.waitUntil((async()=>{if(count!==null){try{if(count>0&&self.navigator?.setAppBadge)await self.navigator.setAppBadge(count);else if(count===0&&self.navigator?.clearAppBadge)await self.navigator.clearAppBadge()}catch(_){}}await self.registration.showNotification(title,options)})());});
self.addEventListener('notificationclick',event=>{event.notification.close();const target=new URL(event.notification.data?.url||'./notification-center.html',self.location.origin).href;event.waitUntil(self.clients.matchAll({type:'window',includeUncontrolled:true}).then(list=>{for(const client of list){if(new URL(client.url).origin===self.location.origin)return client.navigate(target).then(c=>c?.focus());}return self.clients.openWindow(target);}));});
