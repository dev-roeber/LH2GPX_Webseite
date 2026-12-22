// Vorübergehende Diagnose: Welcher Baustein der Anmeldeseite lässt den WebKit-Inhaltsprozess abstürzen?
const {webkit}=require('playwright'),http=require('node:http'),fs=require('node:fs'),path=require('node:path')
const root=path.resolve('dist'),mime={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.woff':'font/woff','.webp':'image/webp','.png':'image/png'}
const s=http.createServer((q,r)=>{const u=new URL(q.url,'http://x').pathname;if(u==='/auth/providers'){r.setHeader('content-type','application/json');return r.end('{"password":true,"providers":[]}')}const f=path.join(root,u.replace(/\/$/,'/index.html'));if(!fs.existsSync(f)){r.statusCode=404;return r.end()}r.setHeader('content-type',mime[path.extname(f)]||'application/octet-stream');r.end(fs.readFileSync(f))})
const V={
 direkt:{},ueberApp:{app:true},ueberAppFrei:{app:true,frei:true},ohneSW:{app:true,sw:true},ruhig:{ruhe:true},
 ohneH1:{css:'.login-copy h1{animation:none!important}'},ohneKarte:{css:'.login-card{animation:none!important}'},ohneBeide:{css:'.login-copy h1,.login-card{animation:none!important}'},
 ohneClip:{css:'.login-copy h1{background:none!important;-webkit-text-fill-color:#fff!important}'},ohneBild:{css:'.login-scene{background:none!important}'},ohneMotion:{block:'motion.js'},ohneKit:{block:'kit.js'},ohneScene:{block:'scene3d.js'}
}
s.listen(0,'127.0.0.1',async()=>{const url='http://127.0.0.1:'+s.address().port,N=8,name=process.env.VARIANTE,v=V[name];let crash=0;const when=[]
 for(let i=0;i<N;i++){const b=await webkit.launch({headless:true}),ctx=await b.newContext({viewport:{width:390,height:844},...(v.sw?{serviceWorkers:'block'}:{}),...(v.ruhe?{reducedMotion:'reduce'}:{})}),p=await ctx.newPage();p.setDefaultTimeout(9000);let dead='',step='app',t0=0
  p.on('crash',()=>{dead=step+'@'+(Date.now()-t0)})
  if(v.block)await p.route('**/'+v.block,r=>r.abort())
  if(v.css)await p.route('**/login.css',async r=>r.fulfill({contentType:'text/css',body:fs.readFileSync(root+'/login.css','utf8')+v.css}))
  try{
   if(v.app){await p.goto(url+'/#mehr');await p.locator('#mdTracker').waitFor();if(v.frei)await p.evaluate(()=>{releaseMaps()})}
   t0=Date.now();step='navigation';await p.goto(url+'/login.html?reauth=1');step='eingabe'
   await p.locator('#user').fill('test@example.org');await p.locator('#password').fill('synthetic-only');step='bilder'
   const n=await p.evaluate(()=>new Promise(ok=>{let n=0;const t=()=>{n++;requestAnimationFrame(t)};t();setTimeout(()=>ok(n),4000)}));step='ende '+n
  }catch(e){if(!dead)dead=step+' ('+e.message.split('\n')[0].slice(0,60)+')'}
  if(dead){crash++;when.push(dead)}else when.push('ok')
  await b.close().catch(()=>{})
 }
 console.log('DIAG '+name+': '+crash+'/'+N+' '+when.join(', '));process.exit(0)})
