var V="lk-1796810571",D="kn-lessons";
self.addEventListener("install",function(e){e.waitUntil(caches.open(V).then(function(c){return Promise.all(["./","offline.html","icon-192.png","icon-512.png","manifest.webmanifest","app.js?v=1796810571","style.css?v=1796810571","config.js?v=1796810571"].map(function(u){return fetch(new Request(u,{cache:"reload"})).then(function(r){if(r&&r.ok&&r.status===200)return c.put(u,r)}).catch(function(){})}))}).then(function(){return self.skipWaiting()}))});
self.addEventListener("activate",function(e){e.waitUntil(caches.keys().then(function(k){return Promise.all(k.filter(function(x){return x!==V&&x.indexOf("kn-")!==0}).map(function(x){return caches.delete(x)}))}).then(function(){return self.clients.claim()}))});
var M="kn-meta";
function meta(){return caches.open(M).then(function(c){return c.match("/__ktok")}).then(function(m){return m?m.json():{}}).catch(function(){return {}})}
function purge(){return caches.open(D).then(function(c){return c.keys().then(function(ks){return Promise.all(ks.filter(function(r){return /\/priv\//.test(r.url)}).map(function(r){return c.delete(r)}))})}).catch(function(){})}
self.addEventListener("message",function(e){var d=e.data||{};if(d.type!=="ktok")return;e.waitUntil(meta().then(function(o){return ((o.who||"")!==(d.who||"")?purge():Promise.resolve()).then(function(){return caches.open(M).then(function(c){return c.put("/__ktok",new Response(JSON.stringify({t:d.t||"",api:d.api||"",who:d.who||""})))})})}))});
function b2u(b){var s=atob(b),u=new Uint8Array(s.length);for(var i=0;i<s.length;i++)u[i]=s.charCodeAt(i);return u}
function jr(o,st){return new Response(JSON.stringify(o),{status:st,headers:{"Content-Type":"application/json"}})}
function privGet(key,url){return caches.open(D).then(function(c){return c.match(url).then(function(m){if(m)return m;return meta().then(function(o){if(!o.t||!o.api)return jr({err:"Please sign in."},401);
 return fetch(o.api,{method:"POST",headers:{"Content-Type":"text/plain;charset=utf-8"},body:JSON.stringify({a:"asset",t:o.t,k:key}),redirect:"follow"}).then(function(r){return r.json()}).then(function(j){
  if(!j||!j.ok)return jr(j||{},j&&j.deny?403:j&&j.missing?404:401);
  var res=new Response(new Blob([b2u(j.b64)],{type:j.type}),{status:200,headers:{"Content-Type":j.type}});return c.put(url,res.clone()).then(function(){return res})})})})})}
function ranged(q,res){var h=q.headers.get("range");if(!h||res.status!==200)return res;return res.blob().then(function(b){var m=/bytes=(\d*)-(\d*)/.exec(h),a=m&&m[1]?+m[1]:0,z=m&&m[2]?+m[2]:b.size-1;if(z>=b.size)z=b.size-1;if(a>z)a=0;
 return new Response(b.slice(a,z+1),{status:206,headers:{"Content-Type":res.headers.get("Content-Type")||"application/octet-stream","Content-Range":"bytes "+a+"-"+z+"/"+b.size,"Content-Length":String(z-a+1),"Accept-Ranges":"bytes"}})})}
function put(n,r,x){if(x&&x.ok&&x.status===200){var c=x.clone();caches.open(n).then(function(h){h.put(r,c)}).catch(function(){})}return x}
self.addEventListener("fetch",function(e){var r=e.request;if(r.method!=="GET")return;var u=new URL(r.url);if(u.origin!==location.origin||/version\.json$/.test(u.pathname))return;
 var pk=u.pathname.match(/\/priv\/(.+)$/);if(pk){e.respondWith(privGet(decodeURIComponent(pk[1]),u.origin+u.pathname).then(function(x){return ranged(r,x)}).catch(function(){return new Response("",{status:504})}));return}
 if(r.headers.has("range")){e.respondWith(caches.match(u.href).then(function(m){return m||fetch(r)}));return}
 if(/\/vpack\/pack\.json$/.test(u.pathname)){e.respondWith(fetch(r,{cache:"no-cache"}).then(function(x){put(D,r,x);if(x&&x.ok){x.clone().text().then(function(t){var sg=t.length+":"+t.slice(0,200)+t.slice(-200);caches.open(D).then(function(h){return h.match("vpack-sig").then(function(m){return m?m.text():""}).then(function(old){if(old!==sg){return h.keys().then(function(ks){return Promise.all(ks.filter(function(k){return /\/vpack\/[^/]+\.bin$/.test(k.url)}).map(function(k){return h.delete(k)}))}).then(function(){return h.put("vpack-sig",new Response(sg))})}})})}).catch(function(){})}return x}).catch(function(){return caches.match(r)}));return}
 var img=/\/(i\d|la|vpack|voices)\/[^/]+$/.test(u.pathname);
 if(img){e.respondWith(caches.match(r).then(function(m){return m||fetch(r).then(function(x){return put(D,r,x)})}));return}
 var nav=r.mode==="navigate";
 e.respondWith(fetch(r,{cache:"no-cache"}).then(function(x){put(/\/(p|l|m|fonts)\/[^/]+$/.test(u.pathname)?D:V,r,x);if(nav&&x.ok){var c=x.clone();caches.open(V).then(function(h){h.put("./",c)}).catch(function(){})}return x}).catch(function(){return caches.match(r).then(function(m){return m||(nav?caches.match("./").then(function(h){return h||caches.match("offline.html")}):undefined)})}))});
