// Technical error categories only. No raw messages, stacks, coordinates or URLs.
(()=>{
 let sent=0;const seen=new Set();
 const codes=new Set(['Error','TypeError','ReferenceError','RangeError','SyntaxError','URIError','EvalError','AbortError','NetworkError','DOMException']);
 const files=new Set('web.js motion.js perf.js relief.js lod2.js shade.js camera.js playback.js flight.js region.js camguard.js geo.js storage.js statlab.js tripcmp.js journey.js insights.js engine.js terrain.js my-data.js gps.js extras.js atlas.js kit.js core.js cloud.js import-worker.js maplibre.js maplibre-gl.js maplibre-gl-worker.js mediabunny.js tour.js scene3d.js ui.js live.js weather3d.js wxsky.js wxfx.js login.js account.js admin.js landing.js demo.js demo-week.js demo-week-routes.js demo-world.js share.js freigaben.js daybar.js flight.js year3d.js showmap.js tier.js gate.js boot.js mapx.js compare.js report.js redirect.js theme-sync.js analytics.js'.split(' '));
 const kind=name=>codes.has(name)?name:'UnknownError';
 const where=(file,line,col)=>{
  try{
   const url=new URL(file,location.href),name=url.pathname.split('/').pop();
   if(url.origin===location.origin&&files.has(name)&&Number.isInteger(line)&&line>=0&&line<=99999&&Number.isInteger(col)&&col>=0&&col<=99999)return name+':'+line+':'+col;
  }catch{}
  return 'unknown';
 };
 const send=(message,place)=>{
  if(location.protocol!=='https:'||sent>=5)return;
  const key=message+'|'+place;if(seen.has(key))return;seen.add(key);sent++;
  try{fetch('/api/v1/errors',{method:'POST',keepalive:true,credentials:'omit',
   headers:{'Content-Type':'application/json','X-Web1':'1'},
   body:JSON.stringify({message,place,release:'ui-33'})}).catch(()=>{});}catch{}
 };
 addEventListener('error',e=>{if(e.message)send(kind(e.error&&e.error.name),where(e.filename,e.lineno,e.colno));});
 addEventListener('unhandledrejection',e=>send(kind(e.reason&&e.reason.name),'unknown'));
})();
