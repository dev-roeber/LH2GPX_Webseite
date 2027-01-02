// Technical error categories only. No raw messages, stacks, coordinates or URLs.
(()=>{
 let sent=0;const seen=new Set();
 const codes=new Set(['Error','TypeError','ReferenceError','RangeError','SyntaxError','URIError','EvalError','AbortError','NetworkError','DOMException',
  'NotSupportedError','InvalidStateError','QuotaExceededError','NotAllowedError','SecurityError','NotFoundError','NotReadableError','DataCloneError','TimeoutError','EncodingError','UnknownError']);
 const files=new Set('account.js admin-traffic.js admin.js analytics.js atlas.js aura.js book.js boot.js camera.js camguard.js cloud.js compare.js convert.js core.js home.js flatmap.js daybar.js devices.js pair.js memory.js notices.js monthly.js yearly.js radar.js warn.js dayspage.js demo-week-routes.js demo-week.js demo-world.js demo-year.js demo.js engine.js extras.js flight.js freigaben.js gate.js geo.js gps.js import-worker.js insights.js journey.js kit.js landing-app.js landing.js lang-en.js lang.js lifefilm.js live.js livetrack.js lod2.js town.js nature3d.js login.js login3d.js maplibre-gl-worker.js maplibre-gl.js maplibre.js maptools.js mapx.js mediabunny.js motion.js my-data.js pdf.js perf.js places.js playback.js quick.js redirect.js region.js relief.js reliefview.js report.js rhythm.js scene3d.js settings.js shade.js share.js sharefly.js showmap.js stage3d.js statlab.js statpage.js storage.js terrain.js theme-sync.js tier.js tour.js tripcmp.js trips.js ui.js visits.js weather3d.js web.js wxfx.js wxsky.js wxvol.js wxcast.js fireworks.js year3d.js'.split(' '));
 // Fixed reason codes: a device without 3D graphics and a lost connection are no bugs in a script.
 // NameClash: an extension or injected script already uses one of our names. LoadFailed: a file did not load.
 const kind=e=>{
  if(typeof Event==='function'&&e instanceof Event)return 'LoadFailed';
  if(e===null||typeof e!=='object'&&typeof e!=='function')return 'PlainRejection';
  const name=e.name;
  if(name==='SyntaxError'&&/already been declared|duplicate variable|redeclaration of/i.test(e.message||''))return 'NameClash';
  if(name==='GPUInitializationError')return 'NoWebGL';
  if(name==='TypeError'&&/^(Load failed|Failed to fetch|NetworkError when|Importing a module script failed|error loading dynamically)/i.test(e.message||''))return 'NetworkError';
  return codes.has(name)?name:'UnknownError';
 };
 const where=(file,line,col)=>{
  try{
   const url=new URL(file,location.href),name=url.pathname.split('/').pop();
   if(url.origin===location.origin&&files.has(name)&&Number.isInteger(line)&&line>=0&&line<=99999&&Number.isInteger(col)&&col>=0&&col<=99999)return name+':'+line+':'+col;
  }catch{}
  return 'unknown';
 };
 const send=(message,place)=>{
  // Automated browsers (tests, crawlers) are no visitors; they often have no 3D graphics either.
  if(location.protocol!=='https:'||navigator.webdriver||sent>=5)return;
  const key=message+'|'+place;if(seen.has(key))return;seen.add(key);sent++;
  try{fetch('/api/v1/errors',{method:'POST',keepalive:true,credentials:'omit',
   headers:{'Content-Type':'application/json','X-Web1':'1'},
   body:JSON.stringify({message,place,release:'ui-aa687f9c'})}).catch(()=>{});}catch{}
 };
 addEventListener('error',e=>{
  // Browsers report skipped size updates this way, without an error: harmless by specification.
  if(!e.message||/^ResizeObserver loop/.test(e.message))return;
  // Without an error object and place: a script from another site, the browser hides everything else.
  send(e.error==null?/^Script error/i.test(e.message)?'ForeignScript':'UnknownError':kind(e.error),where(e.filename,e.lineno,e.colno));
 });
 addEventListener('unhandledrejection',e=>send(kind(e.reason),'unknown'));
 // Caught errors that still belong in the log (web.js and showmap.js without WebGL 2).
 addEventListener('lh2gpx-error',e=>send(kind(e.detail),'unknown'));
})();
