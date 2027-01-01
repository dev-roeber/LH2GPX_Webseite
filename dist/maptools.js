'use strict'
/* LH2GPX · Kartenwerkzeuge, die erst beim Öffnen geladen werden (compare.js, use()):
   slider  Vergleichsregler: zwei Kartenstile oder zwei Jahre, eine zweite Karte liegt genau über der ersten
   shot    Kartenbild: der sichtbare Ausschnitt mit Quellenangabe als PNG
   fly     Freiflug mit Tastatur oder Gamepad
   wiki    Kurzinfo aus Wikipedia, nur nach einem Tipp auf „Wissen zum Ort“ */
const MapExtra=(()=>{
 const rad=Math.PI/180,clamp=(v,a,b)=>Math.max(a,Math.min(b,v))

 /* ---------- Vergleichsregler ---------- */
 const STYLES=[['vector','Modern'],['night','Nacht'],['osm','Straßenkarte'],['sat','Satellit'],['topo','Topografie']]
 const SOURCES={osm:['https://tile.openstreetmap.org/{z}/{x}/{y}.png',19,'© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>'],topo:['https://tile.opentopomap.org/{z}/{x}/{y}.png',17,'© OpenStreetMap contributors, SRTM · <a href="https://opentopomap.org" target="_blank" rel="noopener">OpenTopoMap</a> (CC BY-SA)'],sat:[eox+'s2cloudless_3857/default/g/{z}/{y}/{x}.jpg',13,credits]}
 const WAYS=/^(trk|prog|trail|selseg|pts$|cmp-|account-vectors)/,DROP=/^(live|loc|replay|trk-arrows|trk-rests|trk-hit|trk-hover|relief-cut|radar|slide-)/,COL=['#0072b2','#e07b00']
 let sl=null
 const yearSource=async y=>{
  // Im Webkonto kommen die Jahre vollständig als Kacheln vom Server, sonst aus den geladenen Wegen.
  if(records.some(r=>r.cloud))try{
   const q='?start='+encodeURIComponent(y+'-01-01T00:00:00Z')+'&end='+encodeURIComponent(y+1+'-01-01T00:00:00Z'),base=location.origin+'/api/v1/map/vectors/'
   const r=await fetch(base+'0/0/0.mvt'+q,{headers:{'X-Web1':'1'},cache:'no-store',signal:AbortSignal.timeout(6000)})
   if(r.ok&&r.headers.get('Content-Type')?.includes('mapbox-vector-tile'))return {type:'vector',tiles:[base+'{z}/{x}/{y}.mvt'+q],maxzoom:15}
  }catch{}
  return {type:'geojson',data:MapTools.toFC(current(),y)}}
 const yearLayers=(src,col)=>{const o={source:'slide-year',...(src.type==='vector'?{'source-layer':'tracks'}:{}),type:'line',layout:{'line-cap':'round','line-join':'round'}},w=(a,b,c)=>['interpolate',['linear'],['zoom'],4,a,10,b,16,c]
  return [{...o,id:'slide-year-casing',paint:{'line-color':'#ffffff','line-width':w(4,6,8.5),'line-opacity':.9}},{...o,id:'slide-year-line',paint:{'line-color':col,'line-width':w(2.2,3.6,5.6)}}]}
 // Die zweite Karte übernimmt Gelände, Licht und Wege der ersten. Zeichenflächen (Radar) und eigene WebGL-Ebenen lassen sich nicht kopieren.
 async function rightStyle(o){
  const st=map.getStyle(),gone=id=>['canvas','image'].includes(st.sources[id]?.type)
  let layers=st.layers.filter(l=>!DROP.test(l.id)&&l.type!=='custom'&&!gone(l.source)),sources={...st.sources},glyphs=st.glyphs,sprite=st.sprite
  if(o.mode==='year'){layers=layers.filter(l=>!WAYS.test(l.id));sources['slide-year']=o.srcB;layers.push(...yearLayers(o.srcB,COL[1]))}
  else{
   const keep=layers.filter(l=>l.id!=='bg'&&!l.id.startsWith('base-')&&(l.id!=='dop3d'||o.right==='sat')&&!/^(wood3d|water3d|glow3d|glowres3d|trk-focus)$/.test(l.id))
   let ground
   if(o.right==='vector'||o.right==='night'){const b=await MX.ofmStyle(o.right==='night'?'dark':'liberty');glyphs=b.glyphs;sprite=b.sprite
    for(const [k,v] of Object.entries(b.sources))sources[k==='openmaptiles'?'ofm':'base-r-'+k]=k==='openmaptiles'&&sources.ofm||v
    ground=b.layers.filter(l=>l.type!=='fill-extrusion').map(l=>({...l,id:'base-r-'+l.id,...(l.source?{source:l.source==='openmaptiles'?'ofm':'base-r-'+l.source}:{}),...(l.layout?.['text-field']?{layout:{...l.layout,'text-field':MX.deLabel(l.layout['text-field'])}}:{})}))
   }else{const [url,maxzoom,attribution]=SOURCES[o.right];sources['base-r']={type:'raster',tiles:[url],tileSize:256,maxzoom,attribution};ground=[{id:'base-r',type:'raster',source:'base-r'}]}
   layers=[...layers.filter(l=>l.id==='bg'),...ground,...keep]
  }
  const used=new Set(layers.map(l=>l.source)),t=st.terrain?.source;if(t)used.add(t)
  for(const k of Object.keys(sources))if(!used.has(k))delete sources[k]
  const out={...st,sources,layers};if(glyphs)out.glyphs=glyphs;if(sprite)out.sprite=sprite;else delete out.sprite
  return out
 }
 // Ändert sich links etwas Sichtbares (Stil, 3D, Weg, Datenstand), zieht die rechte Karte nach.
 const signature=()=>[MX.base(),MX.isTilted(),revisionMap,selected?.id,map.getStyle().layers.filter(l=>!DROP.test(l.id)).map(l=>l.id).join(),JSON.stringify(map.getTerrain?.()||null),cfg.trackColor,cfg.safeColors,cfg.allColorMode].join('|')
 // Quellen der rechten Karte gehören in die gemeinsame Quellenangabe.
 function credit(){
  if(map.getLayer('slide-credit'))map.removeLayer('slide-credit');if(map.getSource('slide-credit'))map.removeSource('slide-credit')
  const list=sl&&sl.mode==='style'?[SOURCES[sl.right]?.[2]||'<a href="https://openfreemap.org" target="_blank" rel="noopener">OpenFreeMap</a> © <a href="https://www.openmaptiles.org/" target="_blank" rel="noopener">OpenMapTiles</a> · Daten © <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>']:[]
  if(!list.length)return
  map.addSource('slide-credit',{type:'geojson',data:emptyFC,attribution:list[0]});map.addLayer({id:'slide-credit',type:'circle',source:'slide-credit'})
 }
 async function paintRight(s){
  const job=++s.job,sig=signature()
  try{const st=await rightStyle(s);if(sl!==s||s.job!==job)return
   s.sig=sig
   if(s.B)s.B.setStyle(st,{diff:true})
   else{
    s.B=new maplibregl.Map({container:s.pane,interactive:false,attributionControl:false,style:st,maxPitch:85,fadeDuration:0,pixelRatio:map.getPixelRatio(),maxTileCacheSize:32,center:map.getCenter(),zoom:map.getZoom(),pitch:map.getPitch(),bearing:map.getBearing(),locale:{'Map.Title':'Vergleichskarte'},
     transformRequest:url=>url.startsWith(location.origin+'/api/v1/map/')?{url,headers:{'X-Web1':'1'},credentials:'same-origin'}:{url}})
    s.B.setMissingStyleImageResolver?.(id=>{if(s.B.hasImage(id))return;const im=map.getImage(id);im?.data?s.B.addImage(id,im.data,{pixelRatio:im.pixelRatio,sdf:im.sdf}):s.B.addImage(id,{width:1,height:1,data:new Uint8Array(4)})})
    s.B.on('error',e=>console.warn('Vergleichskarte',e.error?.message));s.B.on('load',()=>{if(sl===s)s.follow()})
    s.B.getCanvas().setAttribute('tabindex','-1');s.pane.inert=true}
   credit()
  }catch(e){if(sl!==s||s.job!==job)return;console.warn(e);say('Die zweite Karte ist gerade nicht erreichbar.')}
 }
 async function years(s){
  const job=++s.job,[a,b]=await Promise.all([yearSource(s.a),yearSource(s.b)]);if(sl!==s||s.job!==job)return
  s.srcA=a;s.srcB=b;left(s);await paintRight(s)
 }
 function left(s){
  for(const id of ['slide-year-line','slide-year-casing'])if(map.getLayer(id))map.removeLayer(id)
  if(map.getSource('slide-year'))map.removeSource('slide-year')
  if(!s)return
  map.addSource('slide-year',s.srcA);for(const l of yearLayers(s.srcA,COL[0]))map.addLayer(l)
 }
 function slider(o={}){
  stop();const ys=MapTools.years(current()),two=ys.length>1,host=map.getContainer(),geo=document.querySelector('#geo')
  if(heat)document.querySelector('#heat').click()
  const s=sl={mode:o.mode==='year'&&two?'year':'style',right:MX.base()==='sat'||MX.base()==='hybrid'?'vector':'sat',a:o.a??ys[1],b:o.b??ys[0],pct:50,job:0,B:null,marks:[]}
  if(s.a===s.b&&two)s.a=ys.find(y=>y!==s.b)
  s.pane=document.createElement('div');s.pane.className='sl-pane';s.pane.setAttribute('aria-hidden','true')
  s.bar=document.createElement('div');s.bar.className='sl-line';Object.entries({role:'slider',tabindex:0,'aria-label':'Schieber zwischen den Karten','aria-valuemin':3,'aria-valuemax':97}).forEach(([k,v])=>s.bar.setAttribute(k,v));s.bar.innerHTML='<i aria-hidden="true">'+icon('swap')+'</i>'
  host.querySelector('.maplibregl-canvas-container').after(s.pane,s.bar)
  s.head=document.createElement('section');s.head.className='sl-head';s.head.setAttribute('aria-label','Vergleichsregler');geo.append(s.head)
  const put=v=>{s.pct=clamp(v,3,97);s.pane.style.clipPath='inset(0 0 0 '+s.pct+'%)';s.bar.style.left=s.pct+'%';s.bar.setAttribute('aria-valuenow',Math.round(s.pct));s.bar.setAttribute('aria-valuetext',Math.round(s.pct)+' % links')}
  let drag=false
  s.bar.onpointerdown=e=>{drag=true;s.bar.setPointerCapture(e.pointerId);e.stopPropagation()}
  s.bar.onpointermove=e=>{if(!drag)return;const r=host.getBoundingClientRect();put((e.clientX-r.left)/r.width*100)}
  s.bar.onpointerup=s.bar.onpointercancel=()=>{drag=false}
  s.bar.onkeydown=e=>{const d={ArrowLeft:-2,ArrowRight:2,PageDown:-10,PageUp:10}[e.key],v=e.key==='Home'?0:e.key==='End'?100:d&&s.pct+d;if(v==null||Number.isNaN(v))return;e.preventDefault();e.stopPropagation();put(v)}
  s.follow=()=>s.B?.jumpTo({center:map.getCenter(),zoom:map.getZoom(),pitch:map.getPitch(),bearing:map.getBearing(),padding:map.getPadding()})
  s.idle=()=>{
   if(map.getLayer('radar')&&map.getLayoutProperty('radar','visibility')!=='none')map.setLayoutProperty('radar','visibility','none') // sonst regnet es nur links
   if(s.sig&&s.sig!==signature()&&(s.mode==='style'||s.srcB)){if(s.mode==='year')left(s);s.sig='';paintRight(s)}}
  s.resize=new ResizeObserver(()=>{s.B?.resize();s.follow()});s.resize.observe(host)
  map.on('move',s.follow);map.on('idle',s.idle)
  const pick=(id,label,list,v)=>'<label><span>'+label+'</span><select data-sl="'+id+'">'+list.map(([k,t])=>'<option value="'+k+'"'+(String(k)===String(v)?' selected':'')+'>'+t+'</option>').join('')+'</select></label>'
  const draw=()=>{const Y=ys.map(y=>[y,y]),name={hybrid:'Hybrid',local:'Nur deine Wege'}[MX.base()]||STYLES.find(x=>x[0]===MX.base())?.[1]||'Karte'
   s.head.innerHTML=(two?pick('mode','Vergleich',[['style','Stile'],['year','Jahre']],s.mode):'')+(s.mode==='year'?pick('a','<i style="background:'+COL[0]+'"></i>Links',Y,s.a)+pick('b','<i style="background:'+COL[1]+'"></i>Rechts',Y,s.b):'<span class="sl-name"><span>Links</span><b>'+name+'</b></span>'+pick('right','Rechts',STYLES,s.right))+
    '<button type="button" class="ui-btn icon" aria-label="Vergleich beenden" title="Vergleich beenden">'+icon('close')+'</button>'
   s.head.querySelector('button').onclick=()=>{stop();document.querySelector('#mapTools').focus({preventScroll:true})}
   for(const el of s.head.querySelectorAll('select'))el.onchange=()=>{const k=el.dataset.sl,v=el.value;s[k]=k==='a'||k==='b'?+v:v;if(k==='mode'){draw();s.head.querySelector('[data-sl="mode"]').focus()}go()}}
  const go=()=>{MX.hideWays(s.mode==='year');if(s.mode==='year')years(s);else{left(null);paintRight(s)}}
  put(50);draw();ready.then(()=>{if(sl===s)go()});s.bar.focus({preventScroll:true})
  if(!cfg.online)say('Ohne Online-Karte lassen sich nur Jahre vergleichen.')
 }
 function stopSlider(){
  const s=sl;if(!s)return;sl=null;s.job++;map.off('move',s.follow);map.off('idle',s.idle);s.resize.disconnect()
  try{s.B?.remove()}catch(e){console.warn(e)}
  s.pane.remove();s.bar.remove();s.head.remove();left(null);credit()
  if(map.getLayer('radar'))map.setLayoutProperty('radar','visibility','visible')
  MX.hideWays(false)
 }

 /* ---------- Kartenbild ---------- */
 const frame=(m,draw)=>new Promise((ok,no)=>{const t=setTimeout(()=>no(Error('Kein Bild')),6000);m.once('render',()=>{clearTimeout(t);try{draw();ok()}catch(e){no(e)}});m.triggerRepaint()})
 function lines(g,text,width){text=Lang.t(text);const out=[''];for(const w of text.split(/\s+/)){const t=out.at(-1)?out.at(-1)+' '+w:w;if(g.measureText(t).width>width&&out.at(-1))out.push(w);else out[out.length-1]=t}return out}
 async function picture(){
  const cv=map.getCanvas(),host=map.getContainer(),k=cv.width/host.clientWidth,W=cv.width,H=cv.height
  const c=document.createElement('canvas'),g=c.getContext('2d'),fs=Math.round(11*k),font='500 '+fs+'px "DM Sans",system-ui,sans-serif',pad=Math.round(10*k)
  g.font=font;const text=host.querySelector('.maplibregl-ctrl-attrib-inner')?.textContent.trim()||'',brand='LH2GPX',bw=g.measureText(brand).width*1.3+pad*2,rows=text?lines(g,text,W-pad*2-bw):[],bar=Math.max(1,rows.length)*Math.round(fs*1.4)+pad*2
  c.width=W;c.height=H+bar
  await frame(map,()=>{g.filter=cv.style.filter||'none';g.drawImage(cv,0,0);g.filter='none'})
  if(sl?.B)await frame(sl.B,()=>{const x=Math.round(W*sl.pct/100);g.save();g.beginPath();g.rect(x,0,W-x,H);g.clip();g.drawImage(sl.B.getCanvas(),0,0,W,H);g.restore();g.fillStyle='#fff';g.fillRect(x-Math.round(k),0,Math.round(2*k),H)})
  for(const l of host.querySelectorAll('canvas.mx-wx3-fx'))if(l.width&&l.offsetWidth)g.drawImage(l,0,0,W,H)
  // Start und Ziel sind Knöpfe über der Karte, im Bild werden sie zu Punkten.
  const at=host.getBoundingClientRect();for(const [cls,col] of [['.mx-start','#0f7a4a'],['.mx-finish','#c2410c']]){const e=host.querySelector(cls);if(!e?.offsetWidth)continue
   const b=e.getBoundingClientRect(),x=(b.left+b.width/2-at.left)*k,y=(b.top+b.height/2-at.top)*k;if(x<0||y<0||x>W||y>H||sl&&x>W*sl.pct/100)continue;g.beginPath();g.arc(x,y,7*k,0,7);g.fillStyle=col;g.fill();g.lineWidth=2.5*k;g.strokeStyle='#fff';g.stroke()}
  g.fillStyle='#10211a';g.fillRect(0,H,W,bar);g.fillStyle='#d4e8df';g.font=font;g.textBaseline='top'
  rows.forEach((r,i)=>g.fillText(r,pad,H+pad+i*Math.round(fs*1.4)))
  g.font='800 '+Math.round(fs*1.3)+'px "DM Sans",system-ui,sans-serif';g.textAlign='right';g.fillStyle='#fff';g.fillText(brand,W-pad,H+pad)
  const b=await new Promise(ok=>c.toBlob(ok,'image/png'));if(!b)throw Error('Bild leer');return {blob:b,w:c.width,h:c.height}
 }
 async function shot(){
  const {blob,w,h}=await picture(),d=new Date(),name='lh2gpx-karte-'+d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')+'.png'
  const file=new File([blob],name,{type:'image/png'}),url=URL.createObjectURL(blob),body=document.createElement('div'),img=new Image(),p=document.createElement('p');body.className='shot-done'
  img.src=url;img.alt='Vorschau des Kartenbilds';p.className='muted';p.textContent=w+' × '+h+' Pixel. Das Bild zeigt deine Wege so, wie du sie gerade siehst. Achte vor dem Teilen auf dein Zuhause.';body.append(img,p)
  const share=navigator.canShare?.({files:[file]})
  LH2GPXKit.sheet({title:'Dein Kartenbild',body,actions:[{label:'Schließen'},...(share?[{label:'Teilen',close:false,onClick:()=>navigator.share({files:[file]}).catch(()=>{})}]:[]),{label:'Speichern',kind:'primary',close:false,onClick:()=>download(blob,name)}]}).addEventListener('close',()=>URL.revokeObjectURL(url))
 }

 /* ---------- Freiflug ---------- */
 const KEYS={KeyW:['go',1],KeyS:['go',-1],KeyD:['side',1],KeyA:['side',-1],KeyE:['up',1],KeyQ:['up',-1],ArrowRight:['turn',1],ArrowLeft:['turn',-1],ArrowUp:['tilt',1],ArrowDown:['tilt',-1]}
 const dead=v=>Math.abs(v)<.15?0:(v-Math.sign(v)*.15)/.85
 // Ein Schritt des Flugs. cam: lat, lng, zoom, pitch, bearing; v: Geschwindigkeiten −1…1 je Achse (laufen weich an und aus); px: Höhe der Karte.
 function step(cam,v,want,dt,px,fast){
  const e=1-Math.exp(-dt*6);for(const k of ['go','side','up','turn','tilt'])v[k]=Math.abs((v[k]||0)+((want[k]||0)-(v[k]||0))*e)<.002&&!want[k]?0:(v[k]||0)+((want[k]||0)-(v[k]||0))*e
  const speed=78271.5*Math.cos(cam.lat*rad)/2**cam.zoom*px*.55*(fast?3:1),b=cam.bearing*rad // je tiefer, desto langsamer
  const n=(Math.cos(b)*v.go-Math.sin(b)*v.side)*speed*dt,o=(Math.sin(b)*v.go+Math.cos(b)*v.side)*speed*dt
  return {lat:clamp(cam.lat+n/111320,-84,84),lng:cam.lng+o/(111320*Math.max(.05,Math.cos(cam.lat*rad))),zoom:clamp(cam.zoom-v.up*dt*1.1,3,18),pitch:clamp(cam.pitch+v.tilt*dt*35,0,80),bearing:cam.bearing+v.turn*dt*60,speed:Math.hypot(v.go,v.side)*speed}
 }
 let fl=null
 const pad=()=>[...(navigator.getGamepads?.()||[])].find(p=>p?.connected&&p.axes.length>=2)
 async function fly(){
  if(fl)return stopFly()
  if(mapOff)return
  stop();if(typeof playing!=='undefined'&&playing)document.querySelector('#play').click()
  const f=fl={down:new Set(),v:{},end:null,was:map.keyboard.isEnabled()},geo=document.querySelector('#geo')
  document.querySelector('#followTime')?.setAttribute('aria-pressed','false')
  f.box=document.createElement('section');f.box.className='fl-box';f.box.setAttribute('aria-label','Freiflug')
  f.box.innerHTML='<div class="fl-top"><b>Freiflug</b><output></output><button type="button" class="ui-btn icon" aria-label="Freiflug beenden" title="Freiflug beenden (Esc)">'+icon('close')+'</button></div><p class="fl-pad" role="status"></p><p class="fl-keys"><span><kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> fliegen</span><span><kbd>←</kbd><kbd>→</kbd> drehen</span><span><kbd>↑</kbd><kbd>↓</kbd> Blick</span><span><kbd>E</kbd><kbd>Q</kbd> höher, tiefer</span><span><kbd>Umschalt</kbd> schneller</span></p>'
  f.box.querySelector('button').onclick=stopFly;geo.append(f.box);map.keyboard.disable()
  const out=f.box.querySelector('output'),note=f.box.querySelector('.fl-pad'),touch=matchMedia('(pointer:coarse)').matches;let pads=null
  const hint=on=>{if(on===pads)return;pads=on;note.textContent=on?'Gamepad verbunden: linker Stick fliegt, rechter Stick dreht und neigt, Schultertasten hinten ändern die Höhe, A fliegt schneller, B beendet.':touch?'Dafür brauchst du eine Tastatur oder ein Gamepad. Verbinde es und drücke eine Taste.':'Ein Gamepad geht auch: verbinden und eine Taste drücken.'}
  f.key=e=>{
   if(e.type==='keyup'){f.down.delete(e.code);if(e.key==='Shift')f.fast=false;return}
   if(document.querySelector('dialog[open]')||e.ctrlKey||e.metaKey||e.altKey||e.target.closest?.('input,select,textarea,[contenteditable]'))return
   if(e.key==='Escape')return stopFly()
   if(e.key==='Shift')f.fast=true
   if(KEYS[e.code]){f.down.add(e.code);e.preventDefault();e.stopPropagation()}}
  f.blur=()=>{f.down.clear();f.fast=false}
  addEventListener('keydown',f.key,true);addEventListener('keyup',f.key,true);addEventListener('blur',f.blur)
  if(!MX.isTilted())await MX.setTilt(true)
  if(fl!==f)return
  f.end=Motion.loop(ms=>{
   if(fl!==f)return false
   const want={},p=pad();let fast=f.fast
   for(const c of f.down){const [k,d]=KEYS[c];want[k]=(want[k]||0)+d}
   hint(!!p)
   if(p){const a=p.axes,b=i=>p.buttons[i]?.value||0;if(b(1)>.5){stopFly();return false}
    want.side=clamp((want.side||0)+dead(a[0]),-1,1);want.go=clamp((want.go||0)-dead(a[1]),-1,1);want.turn=clamp((want.turn||0)+dead(a[2]||0),-1,1);want.tilt=clamp((want.tilt||0)-dead(a[3]||0),-1,1);want.up=clamp((want.up||0)+b(7)-b(6),-1,1);fast||=b(0)>.5}
   if(map.isMoving()||!ms)return // Ziehen mit der Maus und laufende Kamerafahrten haben Vorrang
   const c=map.getCenter(),n=step({lat:c.lat,lng:c.lng,zoom:map.getZoom(),pitch:map.getPitch(),bearing:map.getBearing()},f.v,want,ms/1000,map.getContainer().clientHeight,fast)
   if(!Object.values(f.v).some(Boolean)){if(f.moved){f.moved=false;out.textContent=''}return}
   // jumpTo ruft alle Zuhörer der Karte auf. Wirft einer davon, fliegt es weiter; erst eine Sekunde lang nur Fehler beendet den Flug.
   f.moved=true;try{map.jumpTo({center:[n.lng,n.lat],zoom:n.zoom,pitch:n.pitch,bearing:n.bearing});f.miss=0}catch(e){if(!f.miss)reportError(e);if((f.miss=(f.miss||0)+1)>60){stopFly();return false}}
   const eye=78271.5*Math.cos(n.lat*rad)/2**n.zoom*map.getContainer().clientHeight*1.5*Math.cos(n.pitch*rad);out.textContent='Etwa '+(eye<1000?num(Math.round(eye/10)*10,0)+' m':num(eye/1000,1)+' km')+' über Grund'
  })
  hint(!!pad());map.getCanvas().focus({preventScroll:true})
 }
 function stopFly(){const f=fl;if(!f)return;fl=null;f.end?.();removeEventListener('keydown',f.key,true);removeEventListener('keyup',f.key,true);removeEventListener('blur',f.blur);if(f.was)map.keyboard.enable();f.box.remove();document.querySelector('#mapTools')?.focus({preventScroll:true})}

 /* ---------- Wissen zum Ort ---------- */
 const API='https://'+Lang.lang+'.wikipedia.org/w/api.php?',ASK={action:'query',format:'json',formatversion:'2',origin:'*',redirects:'1',prop:'extracts|description|coordinates|pageprops',ppprop:'disambiguation',exintro:'1',explaintext:'1',exsentences:'3',colimit:'max'}
 const link=t=>'https://'+Lang.lang+'.wikipedia.org/wiki/'+encodeURIComponent(t.replaceAll(' ','_'))
 const gap=(a,b)=>{const h=Math.sin((b.lat-a.lat)*rad/2)**2+Math.cos(a.lat*rad)*Math.cos(b.lat*rad)*Math.sin((b.lon-a.lon)*rad/2)**2;return 12742e3*Math.asin(Math.min(1,Math.sqrt(h)))}
 const read=(json,at)=>(json?.query?.pages||[]).filter(p=>!p.missing&&p.extract&&p.pageprops?.disambiguation==null).map(p=>{const c=p.coordinates?.[0];return {title:p.title,about:p.description||'',text:p.extract.trim(),far:c?gap(at,c):null}})
 async function ask(at,signal){
  const get=async o=>{const r=await fetch(API+new URLSearchParams({...ASK,...o}),{signal,credentials:'omit',referrerPolicy:'no-referrer'});if(!r.ok)throw Error(r.status);return read(await r.json(),at)}
  // Erst der Name selbst. Er zählt nur, wenn der Artikel auch dort liegt: „Neustadt“ gibt es oft.
  if(at.name){const [p]=await get({titles:at.name});if(p&&(p.far==null?at.wide:p.far<(at.wide?2e6:25e3)))return [p]}
  const list=await get({generator:'geosearch',ggscoord:at.lat.toFixed(3)+'|'+at.lon.toFixed(3),ggsradius:'10000',ggslimit:'8',exlimit:'max'}),low=s=>s.toLowerCase(),n=at.name&&low(at.name)
  return list.sort((a,b)=>(n?low(b.title).startsWith(n)-low(a.title).startsWith(n):0)||(a.far??1e9)-(b.far??1e9))
 }
 let job=null,wk=null
 function closeWiki(){job?.abort();job=null;wk?.mark.remove();wk?.root.remove();wk=null}
 function wiki(at){
  if(mapOff)return
  if(fl||sl){if(at.ask)return;stop()}
  at={...at,lat:clamp(at.lat,-90,90),lon:((at.lon+540)%360+360)%360-180}
  closeWiki();const pin=document.createElement('i');pin.className='rt-pin pf-pin';pin.setAttribute('aria-hidden','true')
  const root=document.createElement('section'),mark=new maplibregl.Marker({element:pin}).setLngLat([at.lon,at.lat]).addTo(map);root.className='wk';root.setAttribute('aria-label','Wissen zum Ort')
  root.innerHTML='<div class="wk-top"><b></b><button type="button" class="ui-btn icon" aria-label="Schließen">'+icon('close')+'</button></div><div role="status"></div>'
  document.querySelector('#geo').append(root);wk={root,mark};root.querySelector('button').onclick=()=>{closeWiki();document.querySelector('#mapTools').focus({preventScroll:true})}
  const body=root.querySelector('[role=status]'),head=root.querySelector('b');head.textContent=at.name||'Rund um diesen Punkt'
  const fail=t=>{const f=document.createElement('p'),a=document.createElement('a');f.textContent=t+' ';a.href='https://'+Lang.lang+'.wikipedia.org/w/index.php?search='+encodeURIComponent(at.name||at.lat.toFixed(3)+', '+at.lon.toFixed(3));a.target='_blank';a.rel='noopener noreferrer';a.textContent='Auf Wikipedia suchen';if(at.name)f.append(a);body.replaceChildren(f)}
  const showOne=(list,i)=>{const p=list[i];head.textContent=p.title
   body.innerHTML='<small>'+esc([p.about,p.far!=null&&!at.wide&&p.far>=100?dist(p.far)+' entfernt':''].filter(Boolean).join(' · '))+'</small><p>'+esc(p.text)+'</p><p><a target="_blank" rel="noopener noreferrer" href="'+esc(link(p.title))+'">Weiterlesen</a></p>'+(list.length>1?'<div class="wk-more">'+list.map((q,j)=>j===i?'':'<button type="button" class="ui-btn ui-btn--sm" data-wk="'+j+'">'+esc(q.title)+'</button>').join('')+'</div>':'')+'<small class="wk-src">Wikipedia, <a target="_blank" rel="noopener" href="https://creativecommons.org/licenses/by-sa/4.0/deed.de">CC BY-SA 4.0</a></small>'
   for(const b of body.querySelectorAll('[data-wk]'))b.onclick=()=>showOne(list,+b.dataset.wk)}
  const run=async()=>{const my=job=new AbortController();setTimeout(()=>my.abort(),12000);body.textContent='Wikipedia wird gefragt …'
   try{const list=(await ask(at,my.signal)).slice(0,5);if(!root.isConnected)return;list.length?showOne(list,0):fail('Dazu gibt es keinen Artikel in der Nähe.')}
   catch(e){if(root.isConnected&&(job===my))fail('Wikipedia ist gerade nicht erreichbar.')}}
  if(at.ask){body.innerHTML='<button type="button" class="ui-btn ui-btn--sm">Wissen zum Ort</button><small>Fragt Wikipedia nach diesem Ort. Wikipedia sieht dabei deine IP-Adresse.</small>';body.querySelector('button').onclick=run}
  else run()
 }
 function stop(){stopSlider();stopFly();closeWiki()}
 addEventListener('keydown',e=>{if(e.key==='Escape'&&(sl||wk)&&!document.querySelector('dialog[open]'))stop()})
 return {slider,shot,picture,fly,wiki,stop,step,read,get active(){return sl?'slider':fl?'fly':''},get right(){return sl?.B}}
})()
