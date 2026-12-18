// Lean error reporting: sends uncaught browser errors (scrubbed server-side, no personal data) to /api/v1/errors.
(()=>{
 let sent=0;const seen=new Set();
 const send=(message,place)=>{
  if(location.protocol!=='https:'||sent>=5)return;
  const key=message+'|'+place;if(seen.has(key))return;seen.add(key);sent++;
  try{fetch('/api/v1/errors',{method:'POST',keepalive:true,credentials:'same-origin',
   headers:{'Content-Type':'application/json','X-Web1':'1'},
   body:JSON.stringify({message:String(message).slice(0,500),place:String(place).slice(0,300),release:'ui-32'})}).catch(()=>{});}catch{}
 };
 const where=(file,line,col)=>(String(file||'').split('/').pop().split('?')[0]||location.pathname)+':'+(line||0)+':'+(col||0);
 addEventListener('error',e=>{if(e.message)send(e.message,where(e.filename,e.lineno,e.colno));});
 addEventListener('unhandledrejection',e=>{const r=e.reason;send(r&&r.message||String(r),r&&r.stack?String(r.stack).split('\n')[1]||'':location.pathname);});
})();
