const CACHE='safari-shell-__BUILD_VERSION__';
self.addEventListener('install',event=>{
  event.waitUntil((async()=>{
    const response=await fetch('/precache.json',{cache:'no-store'});
    if(!response.ok)throw new Error('Offline shell manifest unavailable');
    const manifest=await response.json();
    const cache=await caches.open(CACHE);
    await cache.addAll(manifest.files);
    await self.skipWaiting();
  })());
});
self.addEventListener('activate',event=>{
  event.waitUntil((async()=>{
    const keys=await caches.keys();
    await Promise.all(keys.filter(key=>key.startsWith('safari-shell-')&&key!==CACHE).map(key=>caches.delete(key)));
    await self.clients.claim();
  })());
});
self.addEventListener('fetch',event=>{
  const url=new URL(event.request.url);
  if(event.request.method!=='GET'||url.pathname.startsWith('/api')||url.origin!==self.location.origin)return;
  event.respondWith((async()=>{
    try{
      const response=await fetch(event.request);
      if(response.ok){const cache=await caches.open(CACHE);await cache.put(event.request,response.clone());}
      return response;
    }catch{
      return await caches.match(event.request,{ignoreVary:true})||(event.request.mode==='navigate'?await caches.match('/'):null)||Response.error();
    }
  })());
});
