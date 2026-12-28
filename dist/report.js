// Technical error categories only. No raw messages, stacks, coordinates or URLs.
(()=>{
 let sent=0;const seen=new Set();
 const codes=new Set(['Error','TypeError','ReferenceError','RangeError','SyntaxError','URIError','EvalError','AbortError','NetworkError','DOMException']);
 const files=new Set('account.js admin-traffic.js admin.js analytics.js atlas.js boot.js camera.js camguard.js cloud.js compare.js core.js daybar.js dayspage.js demo-week-routes.js demo-week.js demo-world.js demo-year.js demo.js engine.js extras.js flight.js freigaben.js gate.js geo.js gps.js import-worker.js insights.js kit.js landing-app.js landing.js live.js lod2.js login.js login3d.js maplibre-gl-worker.js maplibre-gl.js maplibre.js mapx.js mediabunny.js motion.js my-data.js perf.js places.js playback.js redirect.js region.js relief.js reliefview.js report.js rhythm.js scene3d.js settings.js shade.js share.js sharefly.js showmap.js stage3d.js statlab.js statpage.js storage.js terrain.js theme-sync.js tier.js tour.js tripcmp.js trips.js journey.js ui.js visits.js weather3d.js web.js wxfx.js wxsky.js year3d.js'.split(' '));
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
   body:JSON.stringify({message,place,release:'ui-e834c566'})}).catch(()=>{});}catch{}
 };
 addEventListener('error',e=>{if(e.message)send(kind(e.error&&e.error.name),where(e.filename,e.lineno,e.colno));});
 addEventListener('unhandledrejection',e=>send(kind(e.reason&&e.reason.name),'unknown'));
})();
