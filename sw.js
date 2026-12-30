const root=self.registration.scope
const media=new URL('media1/',root).href
const version='lilt-speed-v1'
const shellKey=new URL('index.html',root).href
async function read(url){try{return await (await caches.open(version)).match(url)}catch{}}
async function store(url,res){
 if(res.status!==200||res.redirected)return
 try{await (await caches.open(version)).put(url,res.clone())}catch{}
}
async function updateShell(){
 const res=await fetch(root,{cache:'reload'})
 if(res.ok&&res.headers.get('content-type')?.includes('text/html')&&!res.redirected){
   const text=await res.clone().text()
   if(text.includes('name="lilt-build"')&&text.trim().endsWith('</html>'))await store(shellKey,res);else throw Error('Incomplete page')
 }
 return res
}
self.addEventListener('install',e=>e.waitUntil(updateShell().catch(()=>null).then(()=>self.skipWaiting())))
self.addEventListener('activate',e=>e.waitUntil(self.clients.claim()))
const loading=new Map()
async function getMedia(url){
 let res=await read(url)
 if(res)return res
 if(!loading.has(url)){
   const p=fetch(url,{credentials:'same-origin'}).then(async r=>{
     if(r.ok&&/^(image|audio|application)\//i.test(r.headers.get('content-type')||''))await store(url,r)
     return r
   }).finally(()=>loading.delete(url))
   loading.set(url,p)
 }
 return (await loading.get(url)).clone()
}
async function mediaResponse(req){
 let res
 try{res=await getMedia(req.url)}catch{return fetch(req)}
 const range=req.headers.get('range')
 if(!range||res.status!==200||!req.url.endsWith('.mp3'))return res
 const match=/^bytes=(\d+)-(\d*)$/i.exec(range)
 if(!match)return fetch(req)
 const bytes=await res.arrayBuffer(),total=bytes.byteLength
 const start=Number(match[1]),end=match[2]?Math.min(total-1,Number(match[2])):total-1
 if(start>end)return new Response(null,{status:416,headers:{'Content-Range':'bytes */'+total}})
 return new Response(bytes.slice(start,end+1),{status:206,headers:{
   'Content-Type':'audio/mpeg','Accept-Ranges':'bytes','Content-Length':String(end-start+1),
   'Content-Range':'bytes '+start+'-'+end+'/'+total}})
}
self.addEventListener('fetch',e=>{
 const req=e.request
 if(req.method!=='GET')return
 const url=new URL(req.url)
 if(url.origin!==self.location.origin)return
 if(req.mode==='navigate'&&[root,shellKey,root+"app.html"].includes(url.origin+url.pathname)){
    const fresh=updateShell()
    e.waitUntil(fresh.then(()=>null,()=>null))
    e.respondWith(read(shellKey).then(async saved=>{
      if(!saved)return fresh
      if((await saved.clone().text()).includes('content="app4"')&&url.pathname.endsWith('/app.html'))return saved
      if(self.navigator?.onLine===false)return saved
      return Promise.race([fresh.then(r=>r.ok?r:saved,()=>saved),new Promise(resolve=>setTimeout(()=>resolve(saved),900))])
    }))
 }else if((req.url.startsWith(media)&&/\.(mp3|webp)$/.test(url.pathname)||['manifest.webmanifest','lili180.png','lili192.png','lili512.png'].some(f=>root+f===req.url))&&!url.search){
    e.respondWith(mediaResponse(req))
 }
})

self.addEventListener('message',e=>{if(e.data==='lilt-check')e.ports[0]?.postMessage('app4')})
