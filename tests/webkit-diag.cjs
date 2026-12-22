// Vorübergehende Diagnose: Welche Variante lässt den WebKit-Inhaltsprozess auf der Anmeldeseite abstürzen?
const {webkit}=require('playwright'),http=require('node:http'),fs=require('node:fs'),path=require('node:path')
const root=path.resolve('dist'),mime={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.woff':'font/woff','.webp':'image/webp','.png':'image/png'}
const s=http.createServer((q,r)=>{const f=path.join(root,new URL(q.url,'http://x').pathname.replace(/\/$/,'/index.html'));if(!fs.existsSync(f)){r.statusCode=404;return r.end()}r.setHeader('content-type',mime[path.extname(f)]||'application/octet-stream');r.end(fs.readFileSync(f))})
const V={
 wieHeute:()=>{releaseMaps()},
 ohneFreigabe:()=>{},
 mapRemove:()=>{map.remove()},
 warten:()=>{releaseMaps();return new Promise(r=>setTimeout(r,400))},
 direkt:null,
 ohneAnimation:()=>{releaseMaps()},
 ohneSW:()=>{releaseMaps()}
}
s.listen(0,'127.0.0.1',async()=>{const url='http://127.0.0.1:'+s.address().port,N=+process.env.N||10
 for(const [name,fn] of Object.entries(V)){let crash=0,when=[]
  for(let i=0;i<N;i++){const b=await webkit.launch({headless:true}),ctx=await b.newContext({viewport:{width:390,height:844},...(name==='ohneSW'?{serviceWorkers:'block'}:{}),...(name==='ohneAnimation'?{reducedMotion:'reduce'}:{})}),p=await ctx.newPage();let dead='',step='app'
   p.on('crash',()=>{dead=step})
   try{
    if(fn){await p.goto(url+'/#mehr');await p.locator('#mdTracker').waitFor();step='freigabe';await p.evaluate(fn)}
    step='navigation';await p.goto(url+'/login.html?reauth=1');step='eingabe'
    await p.locator('#user').fill('test@example.org');await p.locator('#password').fill('synthetic-only');step='bilder'
    await p.evaluate(()=>new Promise(ok=>{let n=0;const t=()=>{n++;requestAnimationFrame(t)};t();setTimeout(()=>ok(n),1000)}))
   }catch(e){if(!dead)dead=step+' ('+e.message.split('\n')[0].slice(0,80)+')'}
   if(dead){crash++;when.push(dead)}
   await b.close().catch(()=>{})
  }
  console.log('DIAG '+name+': '+crash+'/'+N+' '+when.join(', '))
 }
 process.exit(0)})
