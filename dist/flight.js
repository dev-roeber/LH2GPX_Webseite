'use strict'
/* LH2GPX · Kameraflug und Video (Phase 3).
   „Flug“: die Kamera folgt dem gewählten Weg schräg von hinten, Spur und Kometenschweif laufen mit.
   „Video“: derselbe Flug Bild für Bild (wartet auf geladene Kacheln) → MP4 per WebCodecs + mediabunny,
   mit Namensnennung der Kartendienste im Bild. Ohne WebCodecs/H.264 bleibt der Knopf verborgen. */
const Flight=(()=>{
 const rad=Math.PI/180,FPS=30
 let job=0,busy=false
 const calm=()=>Motion.still()
 const tier=()=>typeof Tier==='object'?Tier.level():2
 const o=k=>typeof MX==='object'&&MX.opt?MX.opt(k):'mid'
 const STYLES={follow:'Folgen',side:'Seitlich',orbit:'Umkreisen',top:'Von oben'}
 // Eigene Kamerapunkte je Weg, nur in diesem Browser und nur als Versatz zum Weg (keine Koordinaten).
 const KEY='lh2gpx-cine',keyId=()=>String(replay?.id??replay?.hash??replay?.day??'')
 const store=()=>{try{return JSON.parse(localStorage.getItem(KEY))||{}}catch{return {}}}
 let keys=[],way=null,tempo=[]
 // Kamerapunkte liegen gespeichert in Streckenzeit, im Flug in Filmzeit. So bleiben sie beim Umschalten der Pausen an ihrer Stelle.
 const loadKeys=()=>{keys=(store()[keyId()]||[]).map(k=>({...k,f:way.u(k.f)}))}
 const setWay=()=>{way=Playback.pace(series,replay.pts,cfg.flyPauses!==false);tempo=Playback.speeds(series,replay.pts)}
 // Messwerte an einer Stelle. Fehlendes bleibt leer.
 function values(f){const a=series.at(f),v=a.hole?null:tempo[a.index];return {m:a.m,total:series.d.at(-1),v:v??null,ele:a.p?.[3]??null,t:series.timed?a.time??a.p[2]:null,hole:!!a.hole,stop:way.at(f)}}
 const facts=v=>[dist(v.m),v.v==null?null:num(v.v,v.v<10?1:0)+' km/h',v.ele==null?null:num(v.ele,0)+' m',v.t==null?null:new Date(v.t).toLocaleTimeString('de-DE',{hour:'2-digit',minute:'2-digit'})].filter(Boolean)
 function saveKeys(){const s=store(),id=keyId();if(!id)return;delete s[id];if(keys.length)s[id]=keys.map(k=>({...k,f:way.f(k.f)}));const all=Object.entries(s);try{localStorage.setItem(KEY,JSON.stringify(Object.fromEntries(all.slice(-40))))}catch{say('Kamerapunkte konnten nicht gespeichert werden.')}}
 // Kamerafahrt für den gewählten Weg, ein Eintrag je Bild. Eigene Kamerapunkte überschreiben Abstand, Neigung und Blick.
 const runSecs=()=>Math.max(8,Math.min(70,(8+(series.d?.at(-1)||1)/1000*1.2)*({short:.6,mid:1,long:1.7}[o('flyLen')]||1)))
 function base(fps=FPS){
  const km=(series.d?.at(-1)||1)/1000,n=Math.round(runSecs()*fps)
  const preset=o('camPreset')||'oblique',flat=tier()<1
  const zoom=(km>60?12.6:km>20?13.6:km>6?14.6:15.4)+({near:.8,mid:0,far:-1.2}[o('flyDist')]||0)+({flat:-.3,bird:-.6,oblique:0,chase:.5}[preset]||0)
  return Cine.track(Array.from({length:n+1},(_,i)=>series.at(way.f(i/n)).p),{fps,zoom,pitch:flat?0:{flat:0,bird:38,oblique:60,chase:72}[preset]??60,style:STYLES[cfg.flyStyle]?cfg.flyStyle:'follow',start:map.getBearing()})
 }
 const camOf=(cams,f)=>{const c=Cine.at(cams,f),k=keys.length?Cine.spline(keys,f):null;return k?Cine.place(c,k):c}
 const view=(c,pad)=>({f:c.f,center:ll(nearMap([c.lat,Engine.wrap(c.lng)])),bearing:((c.bearing%360)+360)%360,zoom:c.zoom,pitch:tier()>0?c.pitch:0,padding:pad})
 // Sichtbarer Kartenbereich (mobil liegt die Karte teils unter Kopfzeile und Zeitachse): Läufer ins untere Drittel.
 function frame(){
  const el=map.getContainer(),r=el.getBoundingClientRect(),h=el.clientHeight,pl=$('#player')?.getBoundingClientRect()
  const top=Math.max(r.top,$('.mapbar')?.getBoundingClientRect().bottom||0,0)-r.top,ci=$('.cine')?.getBoundingClientRect(),bot=Math.min(r.bottom,innerHeight,pl?.height?pl.top:Infinity,ci?.height?ci.top:Infinity)-r.top
  if(bot-top<120)return {top:0,bottom:0,left:0,right:0}
  const want=top+(bot-top)*.62,b=Math.max(0,h-bot),t=Math.max(0,Math.min(h-b-60,2*want-bot))
  return {top:t,bottom:b,left:0,right:0}
 }
 function lock(on){busy=on;for(const id of ['flyBtn','videoBtn'])$('#'+id)?.classList.toggle('busy',on);for(const b of all('#player .ui-btn,#play,#seek'))if(!['flyBtn','videoBtn'].includes(b.id))b.disabled=on}
 async function prepare(){
  if(!replay)return null
  stop();followTime.setAttribute('aria-pressed','false')
  if(tier()>0&&typeof MX==='object'&&$('#tilt')?.getAttribute('aria-pressed')!=='true')await MX.setTilt(true)
  return true
 }
 // Weltkugel nur für den Anflug. Ab etwa Zoom 12 sind beide Ansichten deckungsgleich, der Wechsel bleibt unsichtbar.
 let round=false
 const globe=on=>{on=on&&tier()>0;if(on===round)return;round=on;map.getContainer().classList.toggle('space',on);try{map.setProjection({type:on?'globe':'mercator'})}catch(e){console.warn(e)}}
 let hud=null,play=null,cams=[],size=null,low=''
 const pause=s=>{const m=Math.round((s.to-s.from)/60000);return m<60?m+' min':Math.floor(m/60)+' h '+m%60+' min'}
 const clock=ms=>{const t=Math.round(ms/1000);return Math.floor(t/60)+':'+String(t%60).padStart(2,'0')}
 const MANUAL=['dragstart','zoomstart','rotatestart','pitchstart'],byHand=e=>{if(e.originalEvent)play?.pause('manual')}
 async function fly(){
  if(hud){close();return}
  if(busy){job++;return}
  if(!await prepare())return
  const id=++job;setWay();loadKeys();cams=base();if(!cams.length)return
  lock(true);$('#flyBtn').disabled=false;$('#flyBtn').setAttribute('aria-pressed','true')
  let pad=frame();const ms=(cams.length-1)/FPS*1000
  play=Cine.player({ms,approach:{ms:6500,camera:t=>{globe(t<1);return {...Cine.descent(camOf(cams,play.f),t),fall:t<1}}},still:calm,loop:Motion.loop,camera:f=>camOf(cams,f),
   read:()=>{const c=map.getCenter();return {lat:c.lat,lng:c.lng,zoom:map.getZoom(),pitch:map.getPitch(),bearing:map.getBearing()}},
   apply:(c,f)=>{if(id!==job||!replay)throw Error('Weg gewechselt');if(!c.fall)globe(false);cam(view(c,pad));if(play.state!=='transition'||f===0)seek(way.f(f));paint(c)},
   onState:(s,why)=>{if(s!=='transition')globe(false);if(!hud)return;const on=s==='playing'||s==='transition',b=hud.querySelector('[data-c="play"]');hud.dataset.state=s;b.innerHTML=icon(on?'pause':'play');b.setAttribute('aria-label',on?'Pause':'Abspielen')
    note(s==='manual'?'Deine Kamera. Abspielen führt zurück auf die Fahrt.':s==='error'?'Die Fahrt wurde angehalten.':why==='end'?'Ende der Fahrt.':'')}})
  hud=document.createElement('section');hud.className='cine';hud.setAttribute('aria-label','Kamerafahrt')
  hud.innerHTML='<div class="cine-row"><button type="button" class="ui-btn ui-btn--primary ui-btn--icon" data-c="play"></button><div class="cine-line"><div class="cine-marks" aria-hidden="true"></div><input type="range" min="0" max="1000" value="0" aria-label="Position der Kamerafahrt"></div><output data-c="time"></output><button type="button" class="ui-btn ui-btn--secondary ui-btn--icon" data-c="x" aria-label="Kamerafahrt beenden">'+icon('close')+'</button></div>'+
   '<div class="cine-row cine-opts"><label><span class="ui-sr">Kamera</span><select data-c="style">'+Object.entries(STYLES).map(([k,t])=>'<option value="'+k+'">'+t+'</option>').join('')+'</select></label><label><span class="ui-sr">Tempo</span><select data-c="rate"><option value="0.5">0,5×</option><option value="1" selected>1×</option><option value="2">2×</option><option value="4">4×</option></select></label>'+
   (tier()>0?'<button type="button" class="ui-btn ui-btn--secondary ui-btn--sm" data-c="globe" aria-pressed="'+(cfg.flyGlobe!==false)+'" title="Der Flug beginnt im Weltall">Anflug vom Globus</button>':'')+(way.stops.length||cfg.flyPauses===false?'<button type="button" class="ui-btn ui-btn--secondary ui-btn--sm" data-c="pauses" aria-pressed="'+(cfg.flyPauses!==false)+'" title="Aufenthalte ab 3 Minuten laufen im Zeitraffer">Pausen raffen</button>':'')+'<button type="button" class="ui-btn ui-btn--secondary ui-btn--sm" data-c="add" title="Merkt sich Abstand, Neigung und Blickrichtung an dieser Stelle">Kamera merken</button><button type="button" class="ui-btn ui-btn--secondary ui-btn--sm" data-c="prev" aria-label="Voriger Kamerapunkt">'+'‹</button><button type="button" class="ui-btn ui-btn--secondary ui-btn--sm" data-c="next" aria-label="Nächster Kamerapunkt">›</button><button type="button" class="ui-btn ui-btn--secondary ui-btn--sm" data-c="move">Verschieben</button><button type="button" class="ui-btn ui-btn--secondary ui-btn--sm" data-c="del">Löschen</button><button type="button" class="ui-btn ui-btn--secondary ui-btn--sm" data-c="reset">Zurücksetzen</button></div><div class="cine-vals" data-c="vals"></div><p role="status"></p>'
  const q=k=>hud.querySelector('[data-c="'+k+'"]'),range=hud.querySelector('input'),near=()=>keys.findIndex(k=>Math.abs(k.f-play.f)<.004);let grab=null
  function note(t){hud.querySelector('p').textContent=t}
  function marks(){hud.querySelector('.cine-marks').innerHTML=keys.map(k=>'<i style="left:'+k.f*100+'%"></i>').join('');const i=near(),none=!keys.length;hud.classList.toggle('has-keys',!none);q('del').disabled=i<0;q('move').disabled=i<0&&!grab;q('move').textContent=grab?'Hier ablegen':'Verschieben';q('prev').disabled=q('next').disabled=q('reset').disabled=none}
  function paint(c){range.value=Math.round(play.f*1000);const t=clock(ms*play.f)+' / '+clock(ms);q('time').textContent=t;range.setAttribute('aria-valuetext',t);const v=values(way.f(play.f));q('vals').textContent=facts(v).join(' · ');const p=hud.querySelector('p').textContent
   if(c.gap)note('GPS-Lücke: Hier fehlen Messwerte, die Kamera wartet.');else if(v.stop)note('Aufenthalt, '+pause(v.stop)+'. Läuft im Zeitraffer.');else if(/^(GPS-Lücke|Aufenthalt)/.test(p))note('');if(play.state!=='playing')marks()}
  q('style').value=STYLES[cfg.flyStyle]?cfg.flyStyle:'follow'
  range.oninput=()=>play.seek(range.value/1000)
  q('style').onchange=async e=>{cfg.flyStyle=e.target.value;cams=base();if(keys.length)note('Deine Kamerapunkte gelten weiter. Zurücksetzen zeigt die neue Kamera.');if(play.state!=='playing')play.seek(play.f);await save()}
  if(q('pauses'))q('pauses').onclick=async e=>{const on=cfg.flyPauses===false,f=way.f(play.f);cfg.flyPauses=on;e.currentTarget.setAttribute('aria-pressed',String(on));const real=keys.map(k=>way.f(k.f));setWay();keys.forEach((k,i)=>{k.f=way.u(real[i])});cams=base();play.seek(way.u(f));marks();await save()}
  if(q('globe'))q('globe').onclick=async e=>{const on=cfg.flyGlobe===false;cfg.flyGlobe=on;e.currentTarget.setAttribute('aria-pressed',String(on));if(on){play.pause();play.seek(0);play.play('globe')}await save()}
  q('rate').onchange=e=>{play.rate=e.target.value}
  hud.onclick=e=>{const k=e.target.closest('button')?.dataset.c;if(!k)return
   if(k==='play')play.state==='playing'||play.state==='transition'?play.pause():play.play()
   else if(k==='x')close()
   else if(k==='add'){play.pause();const c=map.getCenter(),i=near(),p={f:play.f,...Cine.offset(Cine.at(cams,play.f),{lat:c.lat,lng:c.lng,zoom:map.getZoom(),pitch:map.getPitch(),bearing:map.getBearing()})};if(i>=0)keys[i]=p;else if(keys.length<24)keys.push(p);else return note('Höchstens 24 Kamerapunkte je Weg.');keys.sort((a,b)=>a.f-b.f);saveKeys();marks();note('Kamerapunkt gemerkt. Du hast jetzt '+keys.length+'.')}
   else if(k==='del'){const i=near();if(i>=0){keys.splice(i,1);saveKeys();play.seek(play.f);marks();note('Kamerapunkt gelöscht.')}}
   else if(k==='move'){if(!grab){grab=keys[near()];note('Fahre mit dem Regler an die neue Stelle und tippe auf „Hier ablegen“.')}else{grab.f=play.f;grab=null;keys.sort((a,b)=>a.f-b.f);saveKeys();note('Kamerapunkt verschoben.')}marks()}
   else if(k==='reset'){keys=[];grab=null;saveKeys();play.seek(play.f);marks();note('Alle Kamerapunkte dieses Wegs sind entfernt.')}
   else{const list=k==='next'?keys:[...keys].reverse(),t=list.find(p=>k==='next'?p.f>play.f+.004:p.f<play.f-.004)||list[0];if(t){play.pause();play.seek(t.f)}}}
  hud.onkeydown=e=>{if(e.key==='Escape'){e.preventDefault();close()}else if(e.key===' '&&e.target===range){e.preventDefault();q('play').click()}}
  $('#geo').append(hud);$('#geo').classList.add('cine-on');low=$('#geo').style.getPropertyValue('--player-h');size=new ResizeObserver(()=>{if(hud)$('#geo').style.setProperty('--player-h',hud.offsetHeight+16+'px')});size.observe(hud);for(const t of MANUAL)map.on(t,byHand);map.getCanvasContainer().addEventListener('wheel',wheel,{passive:true})
  marks();q('play').focus({preventScroll:true});pad=frame();play.play(cfg.flyGlobe!==false?'globe':'')
 }
 const wheel=()=>play?.pause('manual')
 function close(){
  if(!hud)return;play?.stop();globe(false);job++;for(const t of MANUAL)map.off(t,byHand);map.getCanvasContainer().removeEventListener('wheel',wheel);const had=hud.contains(document.activeElement);size.disconnect();hud.remove();hud=null;play=null;$('#geo').style.setProperty('--player-h',low)
  $('#geo').classList.remove('cine-on');lock(false);$('#flyBtn').setAttribute('aria-pressed','false');if(had)$('#flyBtn').focus({preventScroll:true})
 }
 addEventListener('hashchange',close)
 // Auf Kacheln warten. Kommt mehrfach nichts mehr (offline, Quelle gestört), wartet der Film je Bild nur noch kurz.
 let late=0
 const idle=()=>new Promise(ok=>{if(map.loaded()&&map.areTilesLoaded()){late=0;return ok()}const done=()=>{clearTimeout(t);late=0;ok()},t=setTimeout(()=>{map.off('idle',done);late++;ok()},late<3?4000:400);map.once('idle',done)})
 // Mit Gelände: Kamerazentrum auf Geländehöhe legen, sonst läuft der Marker oben aus dem Bild.
 const cam=c=>{let e=null;try{e=map.getTerrain?.()?map.queryTerrainElevation(c.center):null}catch{};map.jumpTo(e!=null?{...c,elevation:e}:c)}
 const grab=draw=>new Promise(ok=>{map.once('render',()=>{draw();ok()});map.triggerRepaint()})
 /* ---------- Film ---------- */
 const VID={shape:'wide',res:720,fps:30,stats:true,intro:true,photos:true,globe:false}
 const vid=()=>({...VID,...cfg.vid})
 function video(){
  if(busy){job++;return}
  if(!replay)return
  if(!('VideoEncoder' in window))return say('Dein Browser kann keine Videos erzeugen. Versuch es mit Chrome, Edge oder Safari 17+.')
  close();setWay();const pics=MX.photosFor?.(replay,series)||[]
  const v=vid(),body=document.createElement('div');body.className='film-form'
  const pick=(k,t,list)=>'<label>'+t+'<select data-v="'+k+'">'+list.map(([a,b])=>'<option value="'+a+'"'+(String(v[k])===String(a)?' selected':'')+'>'+b+'</option>').join('')+'</select></label>'
  const tick=(k,t,on)=>'<label class="film-tick"><input type="checkbox" data-v="'+k+'"'+(on?' checked':'')+'> '+t+'</label>'
  body.innerHTML=pick('shape','Format',[['wide','Quer 16:9'],['tall','Hochkant 9:16'],['square','Quadrat 1:1']])+pick('res','Auflösung',[[720,'720p'],[1080,'1080p']])+(tier()>1?pick('fps','Bilder pro Sekunde',[[30,'30'],[60,'60']]):'')+
   tick('stats','Strecke, Tempo, Höhe und Uhrzeit einblenden',v.stats)+tick('intro','Mit Überblick beginnen und enden',v.intro)+(tier()>0?tick('globe','Mit Anflug vom Globus beginnen',v.globe):'')+(pics.length?tick('photos',pics.length===1?'Dein Foto von diesem Weg zeigen':'Deine '+pics.length+' Fotos von diesem Weg zeigen',v.photos):'')+(Playback.stops(series,replay.pts).length?tick('pauses','Aufenthalte ab 3 Minuten raffen',cfg.flyPauses!==false):'')+
   '<p data-v="sum" role="status"></p><p>Der Film entsteht auf deinem Gerät und wird nicht hochgeladen. Er zeigt alles, was auf der Karte zu sehen ist, auch Start und Ziel. Prüfe das, bevor du ihn teilst.</p>'
  const read=()=>{for(const e of body.querySelectorAll('select,input')){const k=e.dataset.v,x=e.type==='checkbox'?e.checked:k==='shape'?e.value:+e.value;if(k==='pauses')cfg.flyPauses=x;else v[k]=x}
   const p=Playback.plan({fps:v.fps,secs:runSecs(),...(v.intro?{}:{intro:0,outro:0})}),z=Playback.size(v.shape,v.res);body.querySelector('[data-v=sum]').textContent=Math.round(p.secs)+' Sekunden, '+z.w+' × '+z.h+', '+num(p.n)+' Bilder. Je mehr Bilder, desto länger dauert es.'}
  body.onchange=read;read()
  LH2GPXKit.sheet({title:'Video erstellen',body,actions:[{label:'Abbrechen'},{label:'Video erstellen',kind:'primary',onClick:()=>{read();cfg.vid=v;Promise.resolve(save()).catch(()=>{});record(v)}}]})
 }
 // Quellen immer lesbar: erst kleiner, dann zwei Zeilen.
 function credits(g,text,W,fs){text=Lang.t(text);let z=fs*.72;const font=()=>g.font=Math.round(z)+'px system-ui,sans-serif';font();while(g.measureText(text).width>W&&z>fs*.5){z-=1;font()}
  if(g.measureText(text).width<=W)return {z,rows:[text]};const w=text.split(' '),rows=[''];for(const x of w){if(rows.at(-1)&&g.measureText(rows.at(-1)+' '+x).width>W)rows.push(x);else rows[rows.length-1]+=(rows.at(-1)?' ':'')+x}return {z,rows}}
 function painter(cv,box,v){
  const g=cv.getContext('2d'),W=cv.width,H=cv.height,k=W/box.w,fs=Math.round(Math.min(W,H)/36),src=map.getCanvas(),cssW=map.getContainer().clientWidth
  const credit=($('#map .maplibregl-ctrl-attrib-inner')?.textContent||'').replace(/\s+/g,' ').trim(),title=($('#track')?.textContent||'').replaceAll('\u2060','')
  const el=replay.pts.map(p=>p[3]),known=el.filter(e=>e!=null),lo=Math.min(...(known.length<2e4?known:known.filter((_,i)=>i%20===0))),hi=Math.max(...(known.length<2e4?known:known.filter((_,i)=>i%20===0)))
  const curve=known.length>1&&hi>lo?Array.from({length:121},(_,i)=>{const e=series.at(way.f(i/120)).p?.[3];return e==null?null:(e-lo)/(hi-lo)}):null
  const put=c=>{const s=c.width/cssW;g.drawImage(c,box.x*s,box.y*s,box.w*s,box.h*s,0,0,W,H)}
  return (step,f,shot)=>{
   if(round){g.fillStyle='#050b18';g.fillRect(0,0,W,H)}g.filter=src.style.filter||'none';put(src);g.filter='none'
   for(const c of map.getContainer().querySelectorAll('.mx-wx3-fx'))if(c.width&&c.style.display!=='none')put(c)
   const a=values(f),p=series.at(f).p
   if(p){const q=map.project(ll(nearMap(p))),x=(q.x-box.x)*k,y=(q.y-box.y)*k,R=fs*.42;g.beginPath();g.arc(x,y,R*2.1,0,7);g.fillStyle='rgba(255,122,61,.28)';g.fill();g.beginPath();g.arc(x,y,R,0,7);g.fillStyle='#ff7a3d';g.fill();g.lineWidth=R*.45;g.strokeStyle='#fff';g.stroke()}
   const c=credits(g,credit,W-fs*7,fs),foot=Math.max(fs*1.9,c.rows.length*c.z*1.25+fs*.6)
   g.fillStyle='rgba(4,14,20,.62)';g.fillRect(0,H-foot,W,foot);g.textBaseline='middle';g.fillStyle='#fff';g.font='700 '+Math.round(fs*1.2)+'px "DM Sans",system-ui,sans-serif';g.fillText('LH2GPX',fs*.8,H-foot/2)
   g.font=Math.round(c.z)+'px system-ui,sans-serif';g.textAlign='right';c.rows.forEach((t,i)=>g.fillText(t,W-fs*.7,H-foot/2+(i-(c.rows.length-1)/2)*c.z*1.25));g.textAlign='left'
   if(title){g.font='700 '+fs+'px "DM Sans",system-ui,sans-serif';let t=title;while(t.length>4&&g.measureText(t).width>W-fs*3)t=t.slice(0,-2);if(t!==title)t=t.trim()+'…';const w=g.measureText(t).width;g.fillStyle='rgba(4,14,20,.55)';g.beginPath();g.roundRect(fs*.7,fs*.7,w+fs*1.4,fs*2,fs*.6);g.fill();g.fillStyle='#fff';g.fillText(t,fs*1.4,fs*1.75)}
   if(shot)polaroid(g,W,H,fs,shot)
   if(!v.stats)return
   const w=Math.min(W-fs*1.4,fs*20),h=curve?fs*6.6:fs*3.9,x=fs*.7,y=H-foot-fs*.7-h,[km,...rest]=facts(a)
   g.fillStyle='rgba(4,14,20,.55)';g.beginPath();g.roundRect(x,y,w,h,fs*.6);g.fill();g.fillStyle='#fff';g.font='700 '+Math.round(fs*1.6)+'px "DM Sans",system-ui,sans-serif';g.fillText(km,x+fs*.8,y+fs*1.35)
   g.font=Math.round(fs*.86)+'px "DM Sans",system-ui,sans-serif';g.fillStyle='#d5e4ea';g.fillText(a.hole?'GPS-Lücke':a.stop?'Aufenthalt '+pause(a.stop)+' · gerafft':rest.join(' · '),x+fs*.8,y+fs*2.85,w-fs*1.6)
   if(curve){const u=way.u(f),X=i=>x+fs*.8+(w-fs*1.6)*i/120,Y=e=>y+h-fs*.6-e*fs*2,line=to=>{g.beginPath();let pen=false;for(let i=0;i<=to;i++){if(curve[i]==null){pen=false;continue}pen?g.lineTo(X(i),Y(curve[i])):g.moveTo(X(i),Y(curve[i]));pen=true}g.stroke()};g.lineWidth=fs*.16;g.lineJoin='round';g.strokeStyle='rgba(255,255,255,.35)';line(120);g.strokeStyle='#ff9a5c';line(Math.round(u*120))}
  }
 }
 // Foto als Bild im Bild: gleitet herein, steht, blendet aus.
 function polaroid(g,W,H,fs,{img,k}){
  const e=k<.14?k/.14:k>.88?(1-k)/.12:1,s=e*e*(3-2*e),m=Math.min(W*(W>H?.34:.52)/img.width,H*.42/img.height),w=img.width*m,h=img.height*m,b=fs*.4,x=W-w-b*2-fs*.9,y=fs*3.6+(1-s)*fs*1.5
  g.save();g.globalAlpha=s;g.shadowColor='rgba(0,0,0,.45)';g.shadowBlur=fs;g.shadowOffsetY=fs*.3;g.fillStyle='#fff';g.beginPath();g.roundRect(x,y,w+b*2,h+b*2,fs*.35);g.fill();g.shadowColor='transparent';g.drawImage(img,x+b,y+b,w,h);g.restore()
 }
 async function loadShots(secs){
  const list=MX.photosFor?.(replay,series)||[],plan=Playback.shots(list.map(p=>way.u(p.f)),secs),out=[]
  for(const s of plan)try{const r=await fetch('/api/v1/photos/'+list[s.i].id,{headers:{'X-Web1':'1'}});if(!r.ok)throw Error(r.status);const full=await createImageBitmap(await r.blob()),z=Math.min(1,1100/Math.max(full.width,full.height)),img=z<1?await createImageBitmap(full,{resizeWidth:Math.round(full.width*z),resizeHeight:Math.round(full.height*z),resizeQuality:'high'}):full;if(img!==full)full.close();out.push({...s,img})}catch(e){console.warn('Foto im Film fehlt',e)}
  if(out.length<plan.length)say((plan.length-out.length)+' Fotos konnten nicht geladen werden und fehlen im Film.')
  return out
 }
 function overview(cams,box){
  const la=cams.map(c=>c.lat),lo=cams.map(c=>c.lng),el=map.getContainer(),m=Math.min(box.w,box.h)*.14,c=map.cameraForBounds([[Math.min(...lo),Math.min(...la)],[Math.max(...lo),Math.max(...la)]],{padding:{left:box.x+m,right:el.clientWidth-box.x-box.w+m,top:box.y+m,bottom:el.clientHeight-box.y-box.h+m},maxZoom:16})
  if(!c)return null;const q=maplibregl.LngLat.convert(c.center);return {lat:q.lat,lng:q.lng,zoom:c.zoom-.25,pitch:tier()>0?42:0,bearing:0}
 }
 async function record(v=vid()){
  if(busy||!await prepare())return
  setWay();loadKeys()
  const id=++job,cams=base(v.fps);if(!cams.length)return
  lock(true);$('#videoBtn').setAttribute('aria-pressed','true')
  const el=map.getContainer(),ratio=map.getPixelRatio(),back={center:map.getCenter(),zoom:map.getZoom(),pitch:map.getPitch(),bearing:map.getBearing(),padding:map.getPadding()},was=percent
  const card=document.createElement('section');card.className='cine film';card.setAttribute('aria-label','Video wird erstellt')
  card.innerHTML='<div class="cine-row"><progress max="1" value="0" aria-label="Fortschritt"></progress><output></output><button type="button" class="ui-btn ui-btn--secondary ui-btn--sm">Abbrechen</button></div><p role="status">Lass diesen Tab offen, solange der Film entsteht.</p>'
  card.querySelector('button').onclick=()=>{job++;card.querySelector('p').textContent='Wird abgebrochen …'};$('#geo').append(card);$('#geo').classList.add('cine-on')
  let out=null,lockScreen=null,shots=[];late=0
  try{
   const M=await import('./mediabunny.js'),{w:W,h:H}=Playback.size(v.shape,v.res)
   if(!await M.canEncodeVideo('avc',{width:W,height:H}))throw Error(v.res>720?'Dieses Gerät schafft 1080p nicht. Wähle 720p.':'H.264-Kodierung wird auf diesem Gerät nicht unterstützt.')
   try{lockScreen=await navigator.wakeLock?.request('screen')}catch{}
   const box=Playback.crop(el.clientWidth,el.clientHeight,v.shape);map.setPixelRatio(Math.min(4,W/box.w))
   const cv=document.createElement('canvas');cv.width=W;cv.height=H
   const paint=painter(cv,box,v),closer=Math.max(-1.6,Math.min(0,Math.log2(box.h/600))),far=v.intro?overview(cams,box):null
   const plan=Playback.plan({fps:v.fps,secs:(cams.length-1)/v.fps,...(far?{}:{intro:0,outro:0}),...(v.globe&&tier()>0?{intro:6}:{})}),pad={top:box.h*.22,bottom:0,left:0,right:0}
   out=new M.Output({format:new M.Mp4OutputFormat({fastStart:'in-memory'}),target:new M.BufferTarget()})
   const vs=new M.CanvasSource(cv,{codec:'avc',bitrate:M.QUALITY_HIGH,keyFrameInterval:2});out.addVideoTrack(vs,{frameRate:v.fps});await out.start()
   if(v.photos)shots=await loadShots((cams.length-1)/v.fps)
   const t0=performance.now(),bar=card.querySelector('progress'),txt=card.querySelector('output')
   for(let i=0;i<plan.n;i++){
    if(id!==job){await out.cancel?.();out=null;say('Video abgebrochen.');return}
    const s=plan.frame(i),f=way.f(s.u),ride=camOf(cams,s.u),near={...ride,zoom:ride.zoom+closer},fall=s.part==='intro'&&v.globe&&tier()>0&&s.k<1,c=fall?Cine.descent(near,s.k):s.k<1?Cine.blend(far,near,s.k):near;globe(fall)
    cam(view({...c,f:s.u},pad));seek(f);await idle();if(typeof Shade==='object')await Shade.update();const now=plan.time(i)-plan.ride,shot=shots.find(x=>now>=x.at&&now<x.to);await grab(()=>{MX.wxAdvance?.(1/v.fps);paint(s,f,shot&&{img:shot.img,k:(now-shot.at)/(shot.to-shot.at)})})
    await vs.add(plan.time(i),1/v.fps)
    if(i%5===0){bar.value=i/plan.n;const left=(performance.now()-t0)/(i+1)*(plan.n-i-1)/1000;txt.textContent=Math.round(i/plan.n*100)+' %'+(i>=20?' · noch etwa '+(left<90?Math.max(5,Math.round(left/5)*5)+' s':Math.round(left/60)+' min'):'')}
   }
   await out.finalize()
   const day=(replay.day||'').replace(/[^0-9-]/g,'')||'weg',name='lh2gpx-flug-'+day+'.mp4',blob=new Blob([out.target.buffer],{type:'video/mp4'});out=null
   finished(blob,name,plan.secs)
  }catch(e){console.warn(e);try{await out?.cancel?.()}catch{};say('Video fehlgeschlagen: '+(e.message||e))}
  finally{globe(false);MX.wxRelease?.();for(const x of shots)x.img.close();lockScreen?.release?.().catch?.(()=>{});card.remove();$('#geo').classList.remove('cine-on');map.setPixelRatio(ratio);map.jumpTo(back);lock(false);if(replay&&!$('#player').hidden)seek(was);$('#videoBtn').setAttribute('aria-pressed','false')}
 }
 /* Fertiges Video anbieten. Auf Handys zuerst über das Teilen-Menü: Nur so kommt es auf dem iPhone in die Fotos.
    Die Vorschau darf fehlen (Sicherheitsregeln, alte Geräte), dann steht dort das Titelbild. */
 function finished(blob,name,secs,{sound=false,poster=null,onSaved,onClose}={}){
  const body=document.createElement('div'),v=document.createElement('video'),file=new File([blob],name,{type:blob.type}),url=URL.createObjectURL(blob),still=poster&&URL.createObjectURL(poster);body.className='film-done'
  const ios=/iP(hone|ad|od)/.test(navigator.userAgent)||/Mac/.test(navigator.userAgent)&&navigator.maxTouchPoints>1,touch=ios||matchMedia('(pointer: coarse)').matches,share=navigator.canShare?.({files:[file]})
  Object.assign(v,{src:url,controls:true,playsInline:true,muted:!sound,loop:!sound});if(still)v.poster=still;v.setAttribute('aria-label','Vorschau');if(!sound&&!calm())v.autoplay=true
  v.onerror=()=>{if(!v.isConnected)return;if(!still)return v.remove();const i=new Image();i.src=still;i.alt='';v.replaceWith(i)}
  const p=document.createElement('p');p.textContent=Math.round(secs)+' Sekunden · '+num(blob.size/1e6,1)+' MB';body.append(v,p)
  if(share&&touch){const h=document.createElement('p');h.textContent=ios?'Tippe auf „Sichern oder teilen“ und dann auf „Video sichern“. Dann liegt es in deinen Fotos.':'Über „Sichern oder teilen“ kannst du es verschicken oder in deinen Fotos ablegen.';body.append(h)}
  const load=()=>{const a=document.createElement('a');a.download=name;a.href=url;document.body.append(a);a.click();a.remove();onSaved?.()}
  const send=()=>navigator.share({files:[file]}).then(()=>onSaved?.()).catch(e=>{if(e.name!=='AbortError'){console.warn(e);say('Teilen ging nicht. Das Video wird als Datei geladen.');load()}})
  const d=LH2GPXKit.sheet({title:'Dein Video ist fertig',body,actions:[{label:'Schließen'},...(share?touch?[{label:'Als Datei laden',close:false,onClick:load},{label:'Sichern oder teilen',kind:'primary',close:false,onClick:send}]:[{label:'Teilen',close:false,onClick:send},{label:'Speichern',kind:'primary',close:false,onClick:load}]:[{label:'Speichern',kind:'primary',close:false,onClick:load}])]})
  // Der Download liest noch nach dem Schließen: die Adresse erst spät freigeben.
  d.addEventListener('close',()=>{v.removeAttribute('src');v.load();setTimeout(()=>{URL.revokeObjectURL(url);if(still)URL.revokeObjectURL(still)},6e5);onClose?.()});say('Video fertig ('+Math.round(secs)+' s).')
 }

 const head=$('#player .row.spread'),ref=$('#open3')
 if(head&&ref){
  Object.assign(paths,{plane:'M2 16l20-8-20-8 4 8-4 8Zm4-8h16',film:'M3 5h18v14H3zM7 5v14M17 5v14M3 9h4M3 15h4M17 9h4M17 15h4'})
  ref.insertAdjacentHTML('beforebegin','<button class="ui-btn ui-btn--secondary fx-btn" id="flyBtn" aria-pressed="false" aria-label="Kameraflug" title="Kamera fliegt den Weg entlang">'+icon('plane')+'<span>Flug</span></button>'+('VideoEncoder' in window?'<button class="ui-btn ui-btn--secondary fx-btn" id="videoBtn" aria-pressed="false" aria-label="Video speichern" title="Kameraflug als MP4-Video speichern">'+icon('film')+'<span>Video</span></button>':''))
  $('#flyBtn').onclick=fly;if($('#videoBtn'))$('#videoBtn').onclick=video
 }
 return {fly,video,record,close,finished,get player(){return play}}
})()
