'use strict'
/* LH2GPX · Geteilte Strecke als Flug: Anflug vom Globus, dann schräg hinter dem Weg über echtes Gelände,
   mit dem Wetter, das beim Teilen eingefroren wurde. Der Besucher fragt keinen Wetterdienst.
   Kamera aus camera.js, Gelände, Himmel und Effekte aus demo-world.js. Fehlende Werte bleiben leer, nichts wird erfunden.
   Gerätestufe 0: flache Karte. Reduzierte Bewegung: Übersicht, abspielen zeigt acht Standbilder. */
const ShareFly=(()=>{
 const FPS=30,STYLES={follow:'Folgen',side:'Seitlich',orbit:'Umkreisen',top:'Von oben'},clamp=(v,a,b)=>Math.max(a,Math.min(b,v))
 const SUN={day:38,low:7,night:-18},num=(n,d=0)=>n.toLocaleString('de-DE',{maximumFractionDigits:d})
 const tier=()=>ShowMap.tier()

 /* Strecke als Maß: Meter je Punkt. Abstände zwischen zwei Abschnitten zählen nicht, große Lücken werden im Flug geschnitten. */
 function measure(segs){
  const pts=[],along=[],jump=new Set();let d=0
  for(const s of segs)s.forEach((p,i)=>{const q=pts.at(-1);if(q){if(i)d+=ShowMap.metres(q,p);else if(ShowMap.metres(q,p)>500)jump.add(pts.length)}pts.push(p);along.push(d)})
  const total=d||1
  function at(f){
   const x=clamp(f,0,1)*total;let lo=0,hi=pts.length-1;while(lo<hi){const m=(lo+hi)>>1;along[m]<x?lo=m+1:hi=m}
   const k=Math.max(1,lo),a=pts[k-1],b=pts[k]||a,g=jump.has(k)?1:clamp((x-along[k-1])/((along[k]-along[k-1])||1),0,1),mix=i=>a[i]==null||b[i]==null?null:a[i]+(b[i]-a[i])*g
   return {k,m:x,p:[mix(0),mix(1)],t:mix(2),ele:mix(3)}
  }
  // Tempo über etwa 60 Sekunden, damit einzelne Messfehler nicht springen.
  function speed(k){let a=k,b=k;while(a>0&&!jump.has(a)&&pts[k][2]-pts[a][2]<30)a--;while(b<pts.length-1&&!jump.has(b+1)&&pts[b][2]-pts[k][2]<30)b++;const s=pts[b][2]-pts[a][2];return s>0?(along[b]-along[a])/s*3.6:null}
  const el=pts.map(p=>p[3]).filter(e=>e!=null),known=el.length>=pts.length*.8&&el.length>1
  return {pts,along,jump,total,at,speed,lo:known?Math.min(...el):null,hi:known?Math.max(...el):null,known}
 }
 /* Kamerabilder über die Streckenlänge. null-Bilder an großen Lücken lösen in Cine einen Schnitt statt eines Flugs aus. */
 function frames(way,n){const out=[];let last=1;for(let i=0;i<=n;i++){const q=way.at(i/n);let cut=false;for(const j of way.jump)if(j>last&&j<=q.k)cut=true;last=q.k;out.push(cut?null:q.p)}return out}
 const seconds=m=>clamp(14+m/1000*1.5,16,75)
 const zoomFor=m=>m>60000?12.6:m>20000?13.4:m>6000?14.6:m>3000?15.2:16

 /* Eingefrorenes Wetter (Stützstellen in Sekunden ab Start) an einer Stelle der Strecke. */
 function weather(w){
  if(!w?.at?.length||typeof Wx!=='object')return null
  const h={...w,t:w.at.map(s=>s*1000)}
  return {at(t){const x=Wx.pick(h,(t??0)*1000);let i=0;h.t.forEach((v,j)=>{if(Math.abs(v-(t??0)*1000)<Math.abs(h.t[i]-(t??0)*1000))i=j});return {...x,light:w.light?.[i]||'day'}},
   range(){const v=(w.temperature_2m||[]).filter(x=>x!=null);return v.length?[Math.min(...v),Math.max(...v)]:null}}
 }
 function profile(way){
  if(!way.known||way.hi-way.lo<1)return ''
  const n=240,lo=way.lo,span=Math.max(20,way.hi-way.lo),pt=[];let last=null
  for(let i=0;i<=n;i++){const e=way.at(i/n).ele??last;if(e==null)continue;last=e;pt.push((i/n*1000).toFixed(1)+' '+(56-(e-lo)/span*50).toFixed(1))}
  const d='M'+pt.join('L'),area=d+'L1000 60L0 60Z'
  return '<svg viewBox="0 0 1000 60" preserveAspectRatio="none" aria-hidden="true"><path class="fly-area" d="'+area+'"/><clipPath id="flyClip"><rect width="0" height="60"/></clipPath><g clip-path="url(#flyClip)"><path class="fly-area on" d="'+area+'"/><path class="fly-line" d="'+d+'"/></g></svg>'
 }
 // Ohne Karte (kein WebGL): Strecke als Zeichnung, die Zahlen bleiben lesbar.
 function flat(host,segs){
  const all=segs.flat(),k=Math.cos(all[0][0]*Math.PI/180),xs=all.map(p=>p[1]*k),ys=all.map(p=>-p[0]),x0=Math.min(...xs),y0=Math.min(...ys),s=Math.max(Math.max(...xs)-x0,Math.max(...ys)-y0)||1e-6,w=(Math.max(...xs)-x0)/s*100,h=(Math.max(...ys)-y0)/s*100
  host.innerHTML='<svg class="fly-flat" viewBox="'+[-6,-6,w+12,h+12].map(v=>v.toFixed(1)).join(' ')+'" role="img" aria-label="Verlauf der Strecke">'+segs.map(g=>'<path d="M'+g.map(p=>((p[1]*k-x0)/s*100).toFixed(2)+' '+((-p[0]-y0)/s*100).toFixed(2)).join('L')+'"/>').join('')+'</svg><p class="fly-nogl">Dein Browser zeigt hier keine 3D-Karte. Die Strecke siehst du als Zeichnung.</p>'
 }

 function mount(box,segs,data={}){
  const way=measure(segs),wx=weather(data.weather),first=wx?.at(0),el=box.querySelector('#map')
  let made;try{made=ShowMap.create(el,segs[0][0],{dark:first?.light==='night'||undefined});if(!made.map)throw Error('Keine Karte')}catch(e){console.warn(e);flat(el,segs);return {way,wx,map:null}}
  const {map,ready}=made,mountains=way.known&&way.hi-way.lo>300
  let sat=mountains&&tier()>0,style='follow',cams=[],player=null,look='',landed=false,ended=false,round=false
  const hud=document.createElement('section');hud.className='fly-hud';hud.setAttribute('aria-label','Flug über die Strecke')
  hud.innerHTML='<div class="fly-line-box">'+profile(way)+'<input type="range" min="0" max="1000" value="0" aria-label="Stelle auf der Strecke"></div><div class="fly-row"><button type="button" class="ui-btn ui-btn--primary" data-f="play">Abspielen</button><output class="fly-vals"></output><span class="fly-opts"><label><span class="ui-sr">Kamera</span><select data-f="style">'+Object.entries(STYLES).map(([k,t])=>'<option value="'+k+'">'+t+'</option>').join('')+'</select></label>'+(tier()>0?'<button type="button" class="ui-btn ui-btn--secondary ui-btn--sm" data-f="sat" aria-pressed="'+sat+'">Satellit</button>':'')+'<button type="button" class="ui-btn ui-btn--secondary ui-btn--sm" data-f="big" aria-pressed="false">Groß</button></span></div>'
  const chip=document.createElement('div');chip.className='fly-wx';chip.hidden=!wx
  box.append(hud,chip);box.classList.add('fly')
  const q=k=>hud.querySelector('[data-f="'+k+'"]'),range=hud.querySelector('input'),clip=hud.querySelector('clipPath rect')
  const pad=()=>{const h=el.clientHeight,b=Math.min(h*.45,hud.offsetHeight+18);return {left:0,right:0,top:Math.round((h-b)*.2),bottom:Math.round(b)}}
  const globe=on=>{on=on&&tier()>0;if(on===round)return;round=on;el.classList.toggle('space',on);try{map.setProjection({type:on?'globe':'mercator'})}catch(e){console.warn(e)}}
  const build=()=>{cams=Cine.track(frames(way,Math.round(seconds(way.total)*FPS)),{fps:FPS,zoom:zoomFor(way.total),pitch:tier()>0?64:0,style,start:map.getBearing()})}
  // Für die wachsende Linie reichen rund 700 Punkte, sonst kostet jedes Bild zu viel.
  const thin=Math.max(1,Math.ceil(way.pts.length/700)),rough=[];way.pts.forEach((p,i)=>{if(i%thin===0||way.jump.has(i)||way.jump.has(i+1)||i===way.pts.length-1)rough.push(i)})
  function trace(a){
   const parts=[[]];for(const i of rough){if(i>=a.k)break;if(way.jump.has(i))parts.push([]);parts.at(-1).push([way.pts[i][1],way.pts[i][0]])}
   const head=[a.p[1],a.p[0]];if(way.jump.has(a.k)&&a.m>=way.along[a.k])parts.push([]);parts.at(-1).push(head)
   const lines=parts.filter(l=>l.length>1),cur=lines.at(-1)||[head,head];map.__run=cur
   map.getSource('run')?.setData({type:'FeatureCollection',features:[...(lines.length?[{type:'Feature',properties:{},geometry:{type:'MultiLineString',coordinates:lines}}]:[]),{type:'Feature',properties:{},geometry:{type:'Point',coordinates:head}}]})
   const tail=cur.slice(-Math.max(6,Math.round(rough.length*.1)));map.getSource('trail')?.setData(tail.length>1?{type:'Feature',properties:{},geometry:{type:'LineString',coordinates:tail}}:{type:'FeatureCollection',features:[]})
  }
  // Himmel, Licht, Gelände und Effekte nur neu setzen, wenn sich sichtbar etwas ändert.
  function dress(a,force){
   const w=wx?.at(a.t),light=w?.light||'day',key=[sat,light,w&&[w.kind,w.code,Math.round(w.precip*2),Math.round(w.wind/8)].join()].join('|')
   if(w){const t=(w.temp!=null?num(w.temp)+' °C · ':'')+w.label+(w.wind>=20&&!w.miss.includes('wind')?' · Wind '+num(w.wind)+' km/h':'');if(chip.textContent!==t)chip.textContent=t}
   if(!landed||key===look&&!force)return;look=key
   try{DemoWorld.weather(map,w||null,{sun:SUN[light],sat,dem:true,sky:light==='night'?'night':!w||w.kind==='clear'?'day':w.kind==='cloud'&&w.cloud<80?'day':'grey',dark:sat||ShowMap.isDark(map),vis:w?.vis!=null&&w.vis<1500?1500:null},segs[0],Motion.still())}catch(e){console.warn(e)}
  }
  function paint(f){
   const a=way.at(f),v=way.speed(a.k);range.value=Math.round(f*1000);clip?.setAttribute('width',f*1000)
   const text=[num(a.m/1000,1)+' km',a.ele==null?null:num(a.ele)+' m',v==null?null:num(v)+' km/h'].filter(Boolean).join(' · ')
   hud.querySelector('output').textContent=text;range.setAttribute('aria-valuetext',num(a.m/1000,1)+' von '+num(way.total/1000,1)+' km'+(a.ele==null?'':', '+num(a.ele)+' m Höhe'));trace(a);dress(a)
  }
  // Kamerazentrum auf Geländehöhe legen, sonst läuft die Spitze in den Bergen aus dem Bild.
  function cam(c){const o={center:[c.lng,c.lat],bearing:((c.bearing%360)+360)%360,zoom:c.zoom,pitch:tier()>0?c.pitch:0,padding:pad()};let e=null;try{e=map.getTerrain?.()?map.queryTerrainElevation(o.center):null}catch{};map.jumpTo(e!=null?{...o,elevation:e}:o)}
  const land=()=>{globe(false);if(!landed){landed=true;dress(way.at(player.f),true)}}
  function overview(){
   globe(false);if(!landed){landed=true;dress(way.at(0),true)}
   ShowMap.fit(map,segs,{pitch:tier()>0?50:0,bearing:-15,padding:{top:60,left:40,right:40,bottom:hud.offsetHeight+40},maxZoom:16})
  }
  function label(){const s=player.state,on=s==='playing'||s==='transition';q('play').textContent=on?'Pause':ended?'Nochmal':player.f>0?'Weiter':'Abspielen'}
  build()
  player=Cine.player({ms:seconds(way.total)*1000,still:Motion.still,loop:Motion.loop,camera:f=>Cine.at(cams,f),
   approach:{ms:6500,camera:t=>{globe(t<1);return {...Cine.descent(Cine.at(cams,0),t),fall:t<1}}},
   read:()=>{const c=map.getCenter();return {lat:c.lat,lng:c.lng,zoom:map.getZoom(),pitch:map.getPitch(),bearing:map.getBearing()}},
   apply:(c,f)=>{if(!c.fall)land();cam(c);paint(f)},
   onState:(s,why)=>{ended=why==='end';if(s!=='transition')globe(false);if(ended){ShowMap.stop(map);clip?.setAttribute('width',1000);overview()}label();data.onState?.(s)}})
  const toggle=()=>player.state==='playing'||player.state==='transition'?player.pause():player.play()
  range.oninput=()=>{ended=false;player.pause();player.seek(range.value/1000);label()}
  q('play').onclick=toggle
  q('style').onchange=e=>{style=e.target.value;build();if(player.state!=='playing'&&player.f>0&&player.f<1)player.seek(player.f)}
  if(q('sat'))q('sat').onclick=e=>{sat=!sat;e.currentTarget.setAttribute('aria-pressed',String(sat));landed=true;dress(way.at(player.f),true)}
  const big=on=>{box.classList.toggle('fly-big',on);q('big').setAttribute('aria-pressed',String(on));q('big').textContent=on?'Verkleinern':'Groß';document.documentElement.classList.toggle('fly-lock',on);requestAnimationFrame(()=>map.resize())}
  q('big').onclick=()=>big(!box.classList.contains('fly-big'))
  addEventListener('keydown',e=>{if(e.key==='Escape'&&box.classList.contains('fly-big')){big(false);q('big').focus()}})
  // Wer die Karte anfasst, übernimmt die Kamera. Abspielen führt zurück auf die Fahrt.
  const mine=e=>{if(e.originalEvent)player.pause('manual')};for(const t of ['dragstart','zoomstart','rotatestart','pitchstart'])map.on(t,mine)
  map.getCanvasContainer().addEventListener('wheel',()=>player.pause('manual'),{passive:true})
  ready.then(()=>{
   el.querySelector('.maplibregl-compact-show')?.classList.remove('maplibregl-compact-show')
   ShowMap.routes(map,[{segs,color:'#ffc94a',fade:.75,sel:true}]);box.classList.add('fly-ready')
   if(ShowMap.calm()){overview();paint(0);ShowMap.stop(map);return}
   globe(tier()>0);cam({...Cine.descent(Cine.at(cams,0),0)});player.play('globe')
  }).catch(e=>console.warn(e))
  label()
  return {way,wx,map,player,play:()=>player.play(),overview}
 }
 return {mount,measure,frames,weather,seconds}
})()
if(typeof module!=='undefined')module.exports=ShareFly
