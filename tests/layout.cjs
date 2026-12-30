// Bildvergleich: Bedienfelder der Karte in festen Größen gegen die Vorlagen in tests/layout/.
// Die Karte selbst ist ausgeblendet (Kacheln und 3D-Bild wechseln je Rechner), verglichen werden nur Lage und Aussehen der Felder.
// Neue Vorlagen nach gewollten Änderungen: LH2GPX_UPDATE=1 node tests/layout.cjs, Bilder ansehen und mit einchecken.
const {chromium}=require(process.env.LH2GPX_PLAYWRIGHT||'playwright')
const {createServer}=require('node:http'),{readFile,writeFile,mkdir}=require('node:fs/promises'),{resolve,extname,sep,join}=require('node:path')
const root=resolve('dist'),base=resolve('tests/layout'),out=resolve('.layout-diff'),update=!!process.env.LH2GPX_UPDATE
const mime={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.png':'image/png','.webp':'image/webp','.woff':'font/woff','.woff2':'font/woff2','.svg':'image/svg+xml'}
const LIMIT=.001 // Anteil abweichender Bildpunkte: gleicher Stand auf anderem Rechner bleibt darunter, ein um 10 Punkte verschobenes Feld liegt darüber
const sizes=[[1440,900],[1024,768],[900,700],[844,390],[667,375],[390,844],[320,568]]
const server=createServer(async(req,res)=>{
 const u=new URL(req.url,'http://localhost')
 if(/^\/(api|auth)\//.test(u.pathname)){res.statusCode=401;res.setHeader('content-type','application/json');return res.end('{}')}
 try{const p=resolve(root,'.'+u.pathname.replace(/\/$/,'/index.html'));if(!p.startsWith(root+sep))throw 0
  res.setHeader('content-type',mime[extname(p)]||'application/octet-stream');res.end(await readFile(p))}catch{res.statusCode=404;res.end('')}
})
// Vergleich im Browser, damit keine weitere Bibliothek nötig ist
const compare=(page,a,b)=>page.evaluate(async([a,b])=>{
 const load=async s=>{const i=new Image();i.src='data:image/png;base64,'+s;await i.decode();const c=new OffscreenCanvas(i.width,i.height),x=c.getContext('2d');x.drawImage(i,0,0);return x.getImageData(0,0,i.width,i.height)}
 const [A,B]=await Promise.all([load(a),load(b)]);if(A.width!==B.width||A.height!==B.height)return{share:1}
 // Ein Bildpunkt zählt nur, wenn auch seine Nachbarn im anderen Bild nicht passen: Kantenglättung wechselt je Browserversion
 const w=A.width,h=A.height,far=(P,i,Q,j)=>Math.max(...[0,1,2].map(k=>Math.abs(P.data[i+k]-Q.data[j+k])))>48
 const lost=(P,Q,x,y)=>{for(let v=Math.max(0,y-1);v<=Math.min(h-1,y+1);v++)for(let u=Math.max(0,x-1);u<=Math.min(w-1,x+1);u++)if(!far(P,(y*w+x)*4,Q,(v*w+u)*4))return false;return true}
 let n=0;const d=new ImageData(w,h)
 for(let y=0,i=0;y<h;y++)for(let x=0;x<w;x++,i+=4){const m=far(A,i,B,i)&&(lost(A,B,x,y)||lost(B,A,x,y));if(m)n++
  const g=255-(255-B.data[i+1])*.25;d.data.set(m?[230,0,60,255]:[g,g,g,255],i)}
 const c=new OffscreenCanvas(A.width,A.height);c.getContext('2d').putImageData(d,0,0)
 const u=new Uint8Array(await(await c.convertToBlob()).arrayBuffer());let s='';for(const v of u)s+=String.fromCharCode(v)
 return{share:n/(A.data.length/4),diff:btoa(s)}},[a,b].map(x=>x.toString('base64')))
;(async()=>{
 let browser;const bad=[]
 try{
  await new Promise(ok=>server.listen(0,'127.0.0.1',ok));const url='http://127.0.0.1:'+server.address().port
  // Ohne Hinting sind Buchstaben auf jedem Rechner gleich breit, sonst verschieben sich Texte um 1 bis 3 Punkte
  browser=await chromium.launch({args:['--font-render-hinting=none','--disable-lcd-text','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']})
  const blank=await(await browser.newContext({locale:'de-DE'})).newPage()
  // Nacheinander: mehrere 3D-Karten zugleich lasten Rechner ohne Grafikkarte aus
  for(const [width,height] of sizes){
   const ctx=await browser.newContext({viewport:{width,height},reducedMotion:'reduce',colorScheme:'light',locale:'de-DE',timezoneId:'Europe/Berlin',serviceWorkers:'block'}),p=await ctx.newPage()
   await p.clock.setFixedTime(new Date('2026-12-28T12:00:00+01:00'))
   await p.route(u=>u.origin!==url,r=>r.abort())
   await p.goto(url+'/#karte');await p.locator('[data-sample][aria-pressed=true]').waitFor({timeout:30000});await p.locator('#player').waitFor()
   for(const mode of ['2d','3d']){
    // Ohne Nachrücken des Ausschnitts (web.js, fitTilted): Jede Kartenbewegung fragt das Radar neu ab, dessen Leiste erschiene mal früher, mal später
    if(mode==='3d'){await p.evaluate(()=>{settle=0;$('#tilt').click()});await p.locator('.mx-scenehud').waitFor({timeout:30000})}
    await p.evaluate(()=>document.fonts.ready)
    await p.addStyleTag({content:'canvas,.maplibregl-marker,.toast,#toast{visibility:hidden!important}*,*::before,*::after{animation:none!important;transition:none!important;caret-color:transparent!important;backdrop-filter:none!important}'})
    const name=width+'x'+height+'-'+mode,file=join(base,name+'.png')
    // Erst vergleichen, wenn zwei Aufnahmen nacheinander gleich sind
    let shot,last;for(let i=0;i<20;i++){
     // Die Quellenangabe klappt je nach Ladezeit von selbst zu, hier steht sie immer offen und mit dem längsten Text
     await p.evaluate(()=>{const e=document.querySelector('#map .maplibregl-ctrl-attrib');e.classList.add('maplibregl-compact-show');e.open=true;e.querySelector('.maplibregl-ctrl-attrib-inner').textContent='Regenradar © Deutscher Wetterdienst | Warnungen © Deutscher Wetterdienst | Mapzen Terrain | OpenFreeMap © OpenMapTiles · Daten © OpenStreetMap'})
     shot=await p.screenshot({animations:'disabled'});if(last&&shot.equals(last))break;last=shot;await p.waitForTimeout(400)}
    if(update){await mkdir(base,{recursive:true});await writeFile(file,shot);console.log('neu: '+name);continue}
    const want=await readFile(file).catch(()=>null),r=want?await compare(blank,want,shot):{share:1}
    console.log(name+': '+(r.share*100).toFixed(2)+' %')
    if(r.share>LIMIT){bad.push(name+(want?' ('+(r.share*100).toFixed(2)+' % anders)':' (Vorlage fehlt)'));await mkdir(out,{recursive:true})
     await writeFile(join(out,name+'.png'),shot);if(r.diff)await writeFile(join(out,name+'-unterschied.png'),Buffer.from(r.diff,'base64'))}
   }
   await ctx.close()
  }
  if(bad.length)throw Error('Kartenlayout weicht ab: '+bad.join(', ')+'. Bilder in .layout-diff/. Gewollt? Dann LH2GPX_UPDATE=1 node tests/layout.cjs')
  console.log('PASS: layout ('+sizes.length*2+' Bilder)')
 }catch(e){console.error(e);process.exitCode=1}finally{await browser?.close();server.close()}
})()
