// Orientierung auf der Karte: Ortsnamen, Grenzen und Ufer liegen über Geländeschatten, Radar und Warnflächen und unter den Wegen,
// auf jeder Online-Karte. Schlechtes Wetter darf die Karte nur begrenzt abdunkeln. Kartendienste sind nachgestellt.
const {chromium}=require(process.env.LH2GPX_PLAYWRIGHT||'playwright')
const {createServer}=require('node:http'),{readFile}=require('node:fs/promises'),{resolve,extname,sep}=require('node:path'),assert=require('node:assert/strict')
const root=resolve('dist'),mime={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.webp':'image/webp','.woff':'font/woff'}
const server=createServer(async(req,res)=>{
 const u=new URL(req.url,'http://localhost')
 if(/^\/(api|auth)\//.test(u.pathname)){res.statusCode=401;res.setHeader('content-type','application/json');return res.end('{}')}
 try{const p=resolve(root,'.'+u.pathname.replace(/\/$/,'/index.html'));if(!p.startsWith(root+sep))throw 0
  res.setHeader('content-type',mime[extname(p)]||'application/octet-stream');res.end(await readFile(p))}catch{res.statusCode=404;res.end('')}
})
const F='https://tiles.openfreemap.org/',src={source:'openmaptiles'}
const style={version:8,glyphs:F+'fonts/{fontstack}/{range}.pbf',sources:{openmaptiles:{type:'vector',url:F+'planet'}},layers:[
 {id:'background',type:'background',paint:{'background-color':'#0c0c0c'}},
 {id:'water',type:'fill',...src,'source-layer':'water',paint:{'fill-color':'#1b1b1d'}},
 {id:'boundary_state',type:'line',...src,'source-layer':'boundary'},
 {id:'place_city',type:'symbol',...src,'source-layer':'place',layout:{'text-field':['get','name']}},
 {id:'highway_name',type:'symbol',...src,'source-layer':'transportation_name',layout:{'text-field':['get','name']}}]}
let satDown=true,satLost=0,satOk=0;const PNG=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==','base64')
const cors={'access-control-allow-origin':'*'}
;(async()=>{
 let browser
 try{
  await new Promise(ok=>server.listen(0,'127.0.0.1',ok))
  browser=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']})
  const ctx=await browser.newContext({viewport:{width:430,height:860},serviceWorkers:'block',locale:'de-DE'}),page=await ctx.newPage(),errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  await ctx.route(u=>u.hostname!=='127.0.0.1',r=>{const u=r.request().url()
   if(u.startsWith(F+'styles/'))return r.fulfill({json:style,headers:cors})
   if(u===F+'planet')return r.fulfill({json:{tilejson:'3.0.0',tiles:[F+'t/{z}/{x}/{y}.pbf'],minzoom:0,maxzoom:14},headers:cors})
   if(u.startsWith(F))return r.fulfill({status:200,body:'',headers:cors})
   if(/maps\.eox\.at/.test(u)){if(satDown){satLost++;return r.abort()}satOk++;return r.fulfill({body:PNG,contentType:'image/png',headers:cors})}
   return r.abort()})
  await page.goto('http://127.0.0.1:'+server.address().port+'/#karte')
  await page.waitForFunction(()=>typeof MX==='object'&&typeof map==='object'&&!!selected&&!!map.getLayer('trk-casing'),null,{timeout:20000})
  for(const tilt of [false,true])for(const base of ['vector','night','osm','sat','hybrid','topo']){
   const name=base+(tilt?' 3D':' flach')
   await page.evaluate(([b,t])=>{cfg.layer=b;cfg.autoNight=false;MX.setTilt(t);MX.mapBase(true)},[base,tilt])
   await page.waitForFunction(t=>map.getLayer('base-n-country-name')&&!!map.getLayer('hill3d')===t,tilt,{timeout:15000})
   const got=await page.evaluate(()=>{

    const ids=map.getStyle().layers.map(l=>l.id),at=id=>ids.indexOf(id),mine=ids.filter(i=>i.startsWith('base-n-'))
    return {ids,mine,low:Math.min(...mine.map(at)),high:Math.max(...mine.map(at)),focus:at('trk-focus'),dim:at('heat-dim'),hill:at('hill3d'),heat:at('heat'),track:at('trk-casing'),
     names:map.getLayoutProperty('base-n-city-name','visibility')||'visible'}})
   assert.ok(got.mine.length>=19,name+': '+got.mine.length+' Ebenen')
   assert.ok(got.low>got.focus&&got.low>got.dim&&got.low>got.hill,name+': über Geländeschatten, Radar und Abdunklung')
   assert.ok(got.high<got.heat&&got.high<got.track,name+': unter den Wegen')
   assert.ok(!got.ids.includes('base-v-place_city')&&!got.ids.includes('base-v-boundary_state'),name+': keine doppelten Namen und Grenzen')
   assert.equal(got.names,!tilt&&['osm','topo'].includes(base)?'none':'visible',name+': Ortsnamen')
  }
  // Schlimmster Fall: Gewitter bei Nacht und Schnee. Helligkeit, Farbe und Kontrast behalten eine Untergrenze.
  for(const [kind,w] of [['Gewitter',{kind:'storm',code:99,precip:20,thunder:true}],['Schnee',{kind:'snow',code:75,snow:3,snowDepth:.5,temp:-15}],['Nebel',{kind:'cloud',fog:true,vis:50}]]){
   const f=await page.evaluate(w=>{const fx=WxFx.create(map,{clear:true,still:()=>true,tier:()=>0});fx.set({cloud:100,wind:90,gust:120,dir:200,temp:5,...w},{sunAlt:-20,dark:true});const f=map.getCanvas().style.filter;fx.destroy();return f},w)
   const v=k=>+f.match(new RegExp(k+'\\(([\\d.]+)'))[1]
   assert.ok(v('brightness')>=.86&&v('saturate')>=.75&&v('contrast')>=.95,kind+': '+f)
  }
  // Fehlende Kacheln holt die Karte nach einer Störung von selbst nach, ohne abzustürzen.
  await page.evaluate(()=>{cfg.layer='sat';MX.setTilt(false);MX.mapBase(true)})
  await page.waitForTimeout(1500);assert.ok(satLost>0,'Störung hat Kacheln getroffen');satDown=false;satOk=0
  await page.evaluate(()=>dispatchEvent(new Event('online')))
  for(let i=0;i<40&&!satOk;i++)await page.waitForTimeout(250);assert.ok(satOk>0,'fehlende Kacheln werden nachgeladen')
  await page.waitForTimeout(800)
  assert.equal(await page.evaluate(()=>Object.entries(map.style.tileManagers).filter(([id])=>id.startsWith('base-')&&map.getSource(id).type==='raster').every(([,m])=>m._inViewTiles.getAllTiles().every(t=>!t.hasData()||t.texture))),true,'jede gezeichnete Kachel hat ein Bild')
  // Der gewählte Weg liegt über parallelen anderen Wegen.
  assert.deepEqual(await page.evaluate(()=>map.getLayoutProperty('trk','line-sort-key')),['get','sel'])
  assert.deepEqual(errors,[])
  console.log('Orientierung auf der Karte: ok')
 }finally{await browser?.close();server.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
