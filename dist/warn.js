'use strict'
/* LH2GPX · Amtliche Wetterwarnungen (DWD Open Data, WFS „Warnungen_Gemeinden_vereinigt“, dazu Küste und Binnenseen).
   Der Browser lädt alle geltenden Warnungen für Deutschland in einem Rutsch (etwa 50 kB) und prüft den Ort selbst:
   Der Wetterdienst erfährt nicht, für welchen Ort du nachsiehst. */
const Warn=(()=>{
 const WFS='https://maps.dwd.de/geoserver/dwd/ows?service=WFS&version=2.0.0&request=GetFeature&outputFormat=application/json&srsName=EPSG:4326&typeName=dwd:'
 const LAYERS=['Warnungen_Gemeinden_vereinigt','Warnungen_Kueste','Warnungen_Binnenseen'],MIN=6e4,EVERY=5*MIN,OLD=30*MIN,FILL='warn-fill',LINE='warn-line',SRC='warn'
 const RANK={Minor:1,Moderate:2,Severe:3,Extreme:4},NAME=['','Wetterwarnung','Markante Wetterwarnung','Unwetterwarnung','Extremes Unwetter'],COLOR=['','#ffeb3b','#fb8c00','#e53935','#880e4f'],HEAT='#c77dff'
 /* ---------- Rechnen (ohne Karte, geprüft in check.cjs) ---------- */
 // Der DWD schreibt die Ereignisse groß: „SCHWERE STURMBÖEN“ → „Schwere Sturmböen“.
 const SMALL=/^(und|mit|oder|vor|bis|in|(extrem|schwer|stark|heftig|leicht|mäßig|streng|orkanartig|ergiebig|verbreitet|markant)(e[rsnm]?)?)$/
 const nice=s=>String(s||'Wetterwarnung').toLowerCase().split(/\s+/).filter(Boolean).map((w,i)=>i&&SMALL.test(w)?w:w.replace(/\p{L}/u,c=>c.toUpperCase())).join(' ')
 const metres=ft=>Math.round(ft*.3048/10)*10
 function read(json){
  if(!Array.isArray(json?.features))throw Error('Warnungen unlesbar')
  const out=[]
  for(const f of json.features){
   const p=f.properties||{},g=f.geometry,polys=g?.type==='MultiPolygon'?g.coordinates:g?.type==='Polygon'?[g.coordinates]:null
   if(!polys?.length||p.STATUS&&p.STATUS!=='Actual'||p.MSGTYPE==='Cancel')continue
   const from=Date.parse(p.ONSET||p.EFFECTIVE||p.SENT),to=p.EXPIRES?Date.parse(p.EXPIRES):Infinity;if(!Number.isFinite(from)||Number.isNaN(to))continue
   const b=[Infinity,Infinity,-Infinity,-Infinity];for(const q of polys)for(const [x,y] of q[0]){if(x<b[0])b[0]=x;if(y<b[1])b[1]=y;if(x>b[2])b[2]=x;if(y>b[3])b[3]=y}
   const early=/VORABINFORMATION/i.test(p.EVENT+' '+p.HEADLINE),low=metres(p.ALTITUDE||0),top=metres(p.CEILING||0)
   out.push({id:p.IDENTIFIER||f.id,event:nice(String(p.EVENT||'').replace(/VORABINFORMATION/i,'').replace(/^\s*UNWETTER\s+(?=\S)/i,'')),early,level:RANK[p.SEVERITY]||1,heat:/HEAT|UV/.test(p.EC_GROUP||''),from,to,low,top:top>0&&top<3000?top:0,area:p.AREADESC||'',text:p.DESCRIPTION||'',hint:p.INSTRUCTION||'',polys,b})
  }
  return out
 }
 const ring=(r,x,y)=>{let on=false;for(let i=0,j=r.length-1;i<r.length;j=i++){const [a,b]=r[i],[c,d]=r[j];if((b>y)!==(d>y)&&x<(c-a)*(y-b)/(d-b)+a)on=!on}return on}
 const inside=(w,x,y)=>x>=w.b[0]&&x<=w.b[2]&&y>=w.b[1]&&y<=w.b[3]&&w.polys.some(q=>ring(q[0],x,y)&&!q.slice(1).some(h=>ring(h,x,y)))
 // Ist etwas von der Warnfläche im Kartenausschnitt [West, Süd, Ost, Nord] zu sehen?
 const touches=(w,v)=>w.b[0]<v[2]&&w.b[2]>v[0]&&w.b[1]<v[3]&&w.b[3]>v[1]&&(inside(w,(v[0]+v[2])/2,(v[1]+v[3])/2)||[[0,1],[0,3],[2,1],[2,3]].some(([i,j])=>inside(w,v[i],v[j]))||w.polys.some(q=>q[0].some(([x,y])=>x>v[0]&&x<v[2]&&y>v[1]&&y<v[3])))
 const valid=(list,now)=>list.filter(w=>w.to>now)
 // Was am Ort gilt: erst das, was dort sicher zählt (ohne Höhengrenze), dann nach Stufe, dann nach Beginn. Doppelte fallen weg.
 function at(list,lon,lat,now){
  const seen=new Set()
  return valid(list,now).filter(w=>inside(w,lon,lat)).sort((a,b)=>(a.low>0)-(b.low>0)||b.level-a.level||a.from-b.from).filter(w=>{const k=[w.event,w.level,w.from,w.to,w.low,w.top].join();return !seen.has(k)&&seen.add(k)})
 }
 // Mitternacht als Ende heißt „24 Uhr“ des Tages davor.
 const day=t=>new Date(t).toDateString()
 function clock(t,now,end){
  const z=new Date(t);if(end&&!z.getHours()&&!z.getMinutes()){const s=clock(t-MIN,now);return s.replace(/\S+ Uhr$/,'24 Uhr')}
  const d=new Date(t),h=d.getMinutes()?d.toLocaleTimeString('de-DE',{hour:'2-digit',minute:'2-digit'}):String(d.getHours()),n=new Date(now),morrow=new Date(n.getFullYear(),n.getMonth(),n.getDate()+1)
  return (day(t)===day(now)?'':day(t)===day(morrow)?'morgen ':d.toLocaleDateString('de-DE',Math.abs(t-now)<6*864e5?{weekday:'short'}:{day:'numeric',month:'numeric'}).replace(/\.$/,'')+' ')+h+' Uhr'
 }
 const span=(w,now)=>(w.from>now?'ab '+clock(w.from,now)+(w.to<Infinity?' bis '+clock(w.to,now,true):''):w.to<Infinity?'bis '+clock(w.to,now,true):'bis auf Weiteres')
 const height=w=>w.low&&w.top?'zwischen '+w.low+' und '+w.top+' m Höhe':w.low?'nur über '+w.low+' m':w.top?'nur unter '+w.top+' m':''
 const shapes=(list,now)=>({type:'FeatureCollection',features:valid(list,now).map(w=>({type:'Feature',properties:{c:w.heat?HEAT:COLOR[w.level],n:w.level,a:w.from>now||w.low||w.early?.5:1},geometry:{type:'MultiPolygon',coordinates:w.polys}}))})
 /* ---------- Karte und Anzeige ---------- */
 function create(o){
  const {map,host,icon}=o
  let list=null,stamp=0,tried=0,lost=false,busy=false,pos=null,drawn='',timer=0,sig=''
  const el=document.createElement('div');el.className='mx-warn';el.hidden=true;el.setAttribute('role','group');el.setAttribute('aria-label','Wetterwarnungen')
  el.innerHTML='<button type="button" class="wn-head" aria-expanded="false" aria-controls="wnBody"><i class="wn-sign">'+icon('alert')+'</i><span><b></b><small></small></span>'+icon('chev')+'</button><div class="wn-body" id="wnBody" tabindex="0" role="region" aria-label="Warnungen im Einzelnen" hidden></div>'
  host.append(el)
  const head=el.querySelector('.wn-head'),title=head.querySelector('b'),sub=head.querySelector('small'),body=el.querySelector('.wn-body')
  const bounds=()=>{try{return map.getBounds()}catch{return null}}
  const wanted=()=>{const b=o.on()&&bounds();return !!b&&b.getEast()>3&&b.getWest()<16&&b.getNorth()>47&&b.getSouth()<56}
  async function get(layer){const r=await fetch(WFS+layer,{credentials:'omit',signal:AbortSignal.timeout?.(40000)});if(!r.ok)throw Error('Warnungen '+r.status);return read(await r.json())}
  async function load(){
   if(busy)return;busy=true;tried=Date.now()
   try{list=(await Promise.all(LAYERS.map(get))).flat();stamp=Date.now();lost=false}catch{lost=true}
   busy=false;paint()
  }
  function spot(){
   const c=map.getCenter().wrap(),b=bounds()
   return pos&&b?.contains([pos[1],pos[0]])?{x:pos[1],y:pos[0],word:'bei dir'}:{x:c.lng,y:c.lat,word:'in der Kartenmitte'}
  }
  function wipe(){for(const l of [FILL,LINE])if(map.getLayer(l))map.removeLayer(l);if(map.getSource(SRC))map.removeSource(SRC);drawn=''}
  // Unter dem Regen, über der Karte. Nah am Boden bleibt nur ein Hauch Farbe, damit Karte und Weg lesbar sind.
  const below=()=>map.getLayer('radar')?'radar':o.before()
  function layer(now){
   const v=valid(list||[],now),k=stamp+'|'+v.length+'|'+v.filter(w=>w.from>now).length
   if(k===drawn&&map.getLayer(FILL))return
   const data=shapes(v,now),s=map.getSource(SRC);if(s)s.setData(data);else map.addSource(SRC,{type:'geojson',data,attribution:'Warnungen © <a href="https://www.dwd.de/warnungen" target="_blank" rel="noopener">Deutscher Wetterdienst</a>'})
   const fade=(a,b)=>['interpolate',['linear'],['zoom'],8,['*',a,['get','a']],13,['*',b,['get','a']]]
   if(!map.getLayer(FILL))map.addLayer({id:FILL,type:'fill',source:SRC,layout:{'fill-sort-key':['get','n']},paint:{'fill-color':['get','c'],'fill-opacity':fade(.3,.05),'fill-antialias':false}},below())
   if(!map.getLayer(LINE))map.addLayer({id:LINE,type:'line',source:SRC,layout:{'line-sort-key':['get','n'],'line-join':'round'},paint:{'line-color':['get','c'],'line-width':['interpolate',['linear'],['zoom'],5,.7,12,2.2],'line-opacity':fade(.8,.7)}},below())
   drawn=k
  }
  const put=(e,t)=>{if(e.textContent!==t)e.textContent=t}
  const make=(tag,cls,text)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(text)e.textContent=text;return e}
  const hue=w=>w.heat?HEAT:COLOR[w.level]
  function item(w,now){
   const d=make('details','wn-item'),s=make('summary'),dot=make('i','wn-dot'),t=make('span');dot.style.background=hue(w);d.dataset.id=w.id
   t.append(make('b','',(w.early?'Vorabinformation: ':'')+w.event),make('small','',[span(w,now),height(w),w.area].filter(Boolean).join(' · ')));s.append(dot,t)
   d.append(s,make('p','wn-level',NAME[w.level]+' · Stufe '+w.level+' von 4'),make('p','',w.text));if(w.hint)d.append(make('p','wn-hint',w.hint));return d
  }
  function hud(now){
   const b=bounds(),p=spot(),here=list?at(list,p.x,p.y,now):[],near=list&&b?valid(list,now).filter(w=>touches(w,[b.getWest(),b.getSouth(),b.getEast(),b.getNorth()])):[],old=list&&now-stamp>OLD
   el.hidden=!(near.length||lost&&(!list||old));if(el.hidden)return
   const w=here[0],when=stamp?clock(stamp,now):''
   el.dataset.level=w?w.level:0;el.style.setProperty('--wn',w?hue(w):'transparent')
   if(!list||old&&!near.length){put(title,'Wetterwarnungen');put(sub,'Gerade nicht abrufbar')}
   else if(w){put(title,(w.early?'Vorab: ':'')+w.event+(here.length>1?' +'+(here.length-1):''));put(sub,old?'Nicht aktuell, Stand '+when:[span(w,now),height(w)].filter(Boolean).join(' · '))}
   else{put(title,'Keine Warnung '+p.word);put(sub,old?'Nicht aktuell, Stand '+when:'Warngebiete im Kartenausschnitt')}
   el.fold?.setAttribute('data-level',el.dataset.level);o.place?.()
   if(body.hidden)return
   const k=[here.map(q=>q.id+span(q,now)).join(),p.word,when,lost].join('|');if(k===sig)return;sig=k
   const open=new Set([...body.querySelectorAll('details[open]')].map(d=>d.dataset.id)),rows=here.map(q=>item(q,now))
   for(const [i,d] of rows.entries())d.open=open.size?open.has(d.dataset.id):i===0
   const foot=make('p','wn-foot','Gilt '+p.word+'. Quelle: Deutscher Wetterdienst'+(when?', Stand '+when:'')+'. '),a=make('a','','Alle Warnungen');a.href='https://www.dwd.de/warnungen';a.target='_blank';a.rel='noopener';foot.append(a)
   const none=!list?'Der Wetterdienst antwortet gerade nicht. Das heißt nicht, dass es keine Warnungen gibt.':here.length?'':'Für diese Stelle gilt keine Warnung. Verschiebe die Karte auf ein farbiges Gebiet, um zu sehen, wovor dort gewarnt wird.'
   body.replaceChildren(...none?[make('p','',none)]:[],...rows,foot)
  }
  async function paint(){
   if(!wanted()){el.hidden=true;return}
   if(o.ready)await o.ready;if(!wanted()){el.hidden=true;return}
   const now=Date.now();if(list)try{layer(now)}catch{drawn=''}
   hud(now)
  }
  // Neu laden alle fünf Minuten, nach einem Fehler nach einer Minute, und nur, wenn die Karte zu sehen ist.
  function update(){
   if(!o.on()){wipe();el.hidden=true;return}
   if(!wanted()){el.hidden=true;return}
   if(!document.hidden&&map.getContainer().offsetWidth&&Date.now()-tried>=(lost?MIN:EVERY)-1000)load()
   paint()
  }
  const follow=()=>{if(!timer)timer=setTimeout(()=>{timer=0;update()},300)}
  function open(on){body.hidden=!on;el.classList.toggle('is-open',on);head.setAttribute('aria-expanded',on);if(on){sig='';hud(Date.now());o.opened?.()}}
  head.onclick=()=>open(body.hidden)
  map.on('moveend',follow);setInterval(()=>{if(!document.hidden)update()},MIN);document.addEventListener('visibilitychange',()=>{if(!document.hidden)update()})
  follow()
  return {el,update,follow,now(p){pos=p||pos;follow()},close(){if(!body.hidden)open(false)},rebuild(){drawn='';this.moved();follow()},refresh(){tried=lost?0:tried;update()},moved(){for(const l of [FILL,LINE])if(map.getLayer(l))try{map.moveLayer(l,below())}catch{}},get state(){return {list,stamp,lost}}}
 }
 return {create,read,nice,at,inside,touches,span,height,shapes,clock}
})()
if(typeof module!=='undefined')module.exports=Warn
