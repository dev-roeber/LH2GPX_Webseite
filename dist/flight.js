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
 let keys=[]
 function saveKeys(){const s=store(),id=keyId();if(!id)return;delete s[id];if(keys.length)s[id]=keys;const all=Object.entries(s);try{localStorage.setItem(KEY,JSON.stringify(Object.fromEntries(all.slice(-40))))}catch{say('Kamerapunkte konnten nicht gespeichert werden.')}}
 // Kamerafahrt für den gewählten Weg, ein Eintrag je Bild. Eigene Kamerapunkte überschreiben Abstand, Neigung und Blick.
 function base(){
  const km=(series.d?.at(-1)||1)/1000,secs=Math.max(8,Math.min(70,(8+km*1.2)*({short:.6,mid:1,long:1.7}[o('flyLen')]||1))),n=Math.round(secs*FPS)
  const preset=o('camPreset')||'oblique',flat=tier()<1
  const zoom=(km>60?12.6:km>20?13.6:km>6?14.6:15.4)+({near:.8,mid:0,far:-1.2}[o('flyDist')]||0)+({flat:-.3,bird:-.6,oblique:0,chase:.5}[preset]||0)
  return Cine.track(Array.from({length:n+1},(_,i)=>series.at(i/n).p),{fps:FPS,zoom,pitch:flat?0:{flat:0,bird:38,oblique:60,chase:72}[preset]??60,style:STYLES[cfg.flyStyle]?cfg.flyStyle:'follow',start:map.getBearing()})
 }
 const camOf=(cams,f)=>{const c=Cine.at(cams,f),k=keys.length?Cine.spline(keys,f):null;return k?Cine.place(c,k):c}
 const view=(c,pad)=>({f:c.f,center:ll(nearMap([c.lat,Engine.wrap(c.lng)])),bearing:((c.bearing%360)+360)%360,zoom:c.zoom,pitch:tier()>0?c.pitch:0,padding:pad})
 function path(){const cams=base(),pad=frame();return cams.map(c=>view(camOf(cams,c.f),pad))}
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
 let hud=null,play=null,cams=[],size=null,low=''
 const clock=ms=>{const t=Math.round(ms/1000);return Math.floor(t/60)+':'+String(t%60).padStart(2,'0')}
 const MANUAL=['dragstart','zoomstart','rotatestart','pitchstart'],byHand=e=>{if(e.originalEvent)play?.pause('manual')}
 async function fly(){
  if(hud){close();return}
  if(busy){job++;return}
  if(!await prepare())return
  const id=++job;keys=store()[keyId()]||[];cams=base();if(!cams.length)return
  lock(true);$('#flyBtn').disabled=false;$('#flyBtn').setAttribute('aria-pressed','true')
  let pad=frame();const ms=(cams.length-1)/FPS*1000
  play=Cine.player({ms,still:calm,loop:Motion.loop,camera:f=>camOf(cams,f),
   read:()=>{const c=map.getCenter();return {lat:c.lat,lng:c.lng,zoom:map.getZoom(),pitch:map.getPitch(),bearing:map.getBearing()}},
   apply:(c,f)=>{if(id!==job||!replay)throw Error('Weg gewechselt');cam(view(c,pad));if(play.state!=='transition'||f===0)seek(f);paint(c)},
   onState:(s,why)=>{if(!hud)return;const on=s==='playing'||s==='transition',b=hud.querySelector('[data-c="play"]');hud.dataset.state=s;b.innerHTML=icon(on?'pause':'play');b.setAttribute('aria-label',on?'Pause':'Abspielen')
    note(s==='manual'?'Deine Kamera. Abspielen führt zurück auf die Fahrt.':s==='error'?'Die Fahrt wurde angehalten.':why==='end'?'Ende der Fahrt.':'')}})
  hud=document.createElement('section');hud.className='cine';hud.setAttribute('aria-label','Kamerafahrt')
  hud.innerHTML='<div class="cine-row"><button type="button" class="ui-btn ui-btn--primary ui-btn--icon" data-c="play"></button><div class="cine-line"><div class="cine-marks" aria-hidden="true"></div><input type="range" min="0" max="1000" value="0" aria-label="Position der Kamerafahrt"></div><output data-c="time"></output><button type="button" class="ui-btn ui-btn--secondary ui-btn--icon" data-c="x" aria-label="Kamerafahrt beenden">'+icon('close')+'</button></div>'+
   '<div class="cine-row cine-opts"><label><span class="ui-sr">Kamera</span><select data-c="style">'+Object.entries(STYLES).map(([k,t])=>'<option value="'+k+'">'+t+'</option>').join('')+'</select></label><label><span class="ui-sr">Tempo</span><select data-c="rate"><option value="0.5">0,5×</option><option value="1" selected>1×</option><option value="2">2×</option><option value="4">4×</option></select></label>'+
   '<button type="button" class="ui-btn ui-btn--secondary ui-btn--sm" data-c="add" title="Merkt sich Abstand, Neigung und Blickrichtung an dieser Stelle">Kamera merken</button><button type="button" class="ui-btn ui-btn--secondary ui-btn--sm" data-c="prev" aria-label="Voriger Kamerapunkt">'+'‹</button><button type="button" class="ui-btn ui-btn--secondary ui-btn--sm" data-c="next" aria-label="Nächster Kamerapunkt">›</button><button type="button" class="ui-btn ui-btn--secondary ui-btn--sm" data-c="move">Verschieben</button><button type="button" class="ui-btn ui-btn--secondary ui-btn--sm" data-c="del">Löschen</button><button type="button" class="ui-btn ui-btn--secondary ui-btn--sm" data-c="reset">Zurücksetzen</button></div><p role="status"></p>'
  const q=k=>hud.querySelector('[data-c="'+k+'"]'),range=hud.querySelector('input'),near=()=>keys.findIndex(k=>Math.abs(k.f-play.f)<.004);let grab=null
  function note(t){hud.querySelector('p').textContent=t}
  function marks(){hud.querySelector('.cine-marks').innerHTML=keys.map(k=>'<i style="left:'+k.f*100+'%"></i>').join('');const i=near(),none=!keys.length;hud.classList.toggle('has-keys',!none);q('del').disabled=i<0;q('move').disabled=i<0&&!grab;q('move').textContent=grab?'Hier ablegen':'Verschieben';q('prev').disabled=q('next').disabled=q('reset').disabled=none}
  function paint(c){range.value=Math.round(play.f*1000);const t=clock(ms*play.f)+' / '+clock(ms);q('time').textContent=t;range.setAttribute('aria-valuetext',t);if(c.gap)note('GPS-Lücke: Hier fehlen Messwerte, die Kamera wartet.');else if(hud.querySelector('p').textContent.startsWith('GPS-Lücke'))note('');if(play.state!=='playing')marks()}
  q('style').value=STYLES[cfg.flyStyle]?cfg.flyStyle:'follow'
  range.oninput=()=>play.seek(range.value/1000)
  q('style').onchange=async e=>{cfg.flyStyle=e.target.value;cams=base();if(keys.length)note('Deine Kamerapunkte gelten weiter. Zurücksetzen zeigt die neue Kamera.');if(play.state!=='playing')play.seek(play.f);await save()}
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
  marks();q('play').focus({preventScroll:true});pad=frame();play.play()
 }
 const wheel=()=>play?.pause('manual')
 function close(){
  if(!hud)return;play?.stop();job++;for(const t of MANUAL)map.off(t,byHand);map.getCanvasContainer().removeEventListener('wheel',wheel);const had=hud.contains(document.activeElement);size.disconnect();hud.remove();hud=null;play=null;$('#geo').style.setProperty('--player-h',low)
  $('#geo').classList.remove('cine-on');lock(false);$('#flyBtn').setAttribute('aria-pressed','false');if(had)$('#flyBtn').focus({preventScroll:true})
 }
 addEventListener('hashchange',close)
 const idle=()=>new Promise(ok=>{if(map.loaded()&&map.areTilesLoaded())return ok();const t=setTimeout(ok,4000);map.once('idle',()=>{clearTimeout(t);ok()})})
 // Mit Gelände: Kamerazentrum auf Geländehöhe legen, sonst läuft der Marker oben aus dem Bild.
 const cam=c=>{let e=null;try{e=map.getTerrain?.()?map.queryTerrainElevation(c.center):null}catch{};map.jumpTo(e!=null?{...c,elevation:e}:c)}
 const grab=draw=>new Promise(ok=>{map.once('render',()=>{draw();ok()});map.triggerRepaint()})
 async function video(){
  if(busy){job++;return}
  if(!('VideoEncoder' in window))return say('Dein Browser kann keine Videos erzeugen. Versuch es mit Chrome, Edge oder Safari 17+.')
  close();if(!await prepare())return;keys=store()[keyId()]||[]
  const cams=path();if(!cams.length)return
  const id=++job;lock(true);$('#videoBtn').setAttribute('aria-pressed','true')
  try{
   const M=await import('./mediabunny.js')
   const src=map.getCanvas(),scale=Math.min(1,1280/Math.max(src.width,src.height))
   const W=Math.round(src.width*scale/2)*2,H=Math.round(src.height*scale/2)*2
   if(!await M.canEncodeVideo('avc',{width:W,height:H}))throw Error('H.264-Kodierung wird auf diesem Gerät nicht unterstützt.')
   const cv=document.createElement('canvas');cv.width=W;cv.height=H;const g=cv.getContext('2d')
   const credit=($('#map .maplibregl-ctrl-attrib-inner')?.textContent||'').replace(/\s+/g,' ').trim(),title=$('#track')?.textContent||''
   const fs=Math.max(12,Math.round(H/42))
   const overlay=()=>{g.filter=src.style.filter||'none';g.drawImage(src,0,0,W,H);g.filter='none';const fx=map.getContainer().querySelector('.mx-wx3-fx');if(fx&&fx.width)g.drawImage(fx,0,0,W,H)
    g.fillStyle='rgba(0,0,0,.42)';g.fillRect(0,H-fs*1.9,W,fs*1.9)
    g.font='700 '+Math.round(fs*1.25)+'px "DM Sans",system-ui,sans-serif';g.fillStyle='#fff';g.textBaseline='middle';g.fillText('LH2GPX',fs*.8,H-fs*.95)
    g.font=Math.round(fs*.72)+'px system-ui,sans-serif';g.textAlign='right';g.fillText(credit.slice(0,160),W-fs*.6,H-fs*.95);g.textAlign='left'
    if(title){g.font='700 '+fs+'px "DM Sans",system-ui,sans-serif';g.fillStyle='rgba(0,0,0,.45)';const w=g.measureText(title).width;g.fillRect(fs*.6,fs*.6,w+fs*1.2,fs*1.9);g.fillStyle='#fff';g.fillText(title,fs*1.2,fs*1.55)}}
   const out=new M.Output({format:new M.Mp4OutputFormat({fastStart:'in-memory'}),target:new M.BufferTarget()})
   const vs=new M.CanvasSource(cv,{codec:'avc',bitrate:M.QUALITY_HIGH,keyFrameInterval:2})
   out.addVideoTrack(vs,{frameRate:FPS});await out.start()
   for(let i=0;i<cams.length;i++){
    if(id!==job){await out.cancel?.();say('Video abgebrochen.');return}
    cam(cams[i]);seek(cams[i].f);await idle();await grab(overlay)
    await vs.add(i/FPS,1/FPS)
    if(i%15===0)say('Video wird erstellt … '+Math.round(i/cams.length*100)+' %')
   }
   await out.finalize()
   const day=(replay.day||'').replace(/[^0-9-]/g,'')||'weg'
   download(new Blob([out.target.buffer],{type:'video/mp4'}),'lh2gpx-flug-'+day+'.mp4')
   say('Video fertig ('+Math.round(cams.length/FPS)+' s).')
  }catch(e){console.warn(e);say('Video fehlgeschlagen: '+(e.message||e))}
  finally{lock(false);$('#videoBtn').setAttribute('aria-pressed','false')}
 }
 const head=$('#player .row.spread'),ref=$('#open3')
 if(head&&ref){
  Object.assign(paths,{plane:'M2 16l20-8-20-8 4 8-4 8Zm4-8h16',film:'M3 5h18v14H3zM7 5v14M17 5v14M3 9h4M3 15h4M17 9h4M17 15h4'})
  ref.insertAdjacentHTML('beforebegin','<button class="ui-btn ui-btn--secondary fx-btn" id="flyBtn" aria-pressed="false" aria-label="Kameraflug" title="Kamera fliegt den Weg entlang">'+icon('plane')+'<span>Flug</span></button>'+('VideoEncoder' in window?'<button class="ui-btn ui-btn--secondary fx-btn" id="videoBtn" aria-pressed="false" aria-label="Video speichern" title="Kameraflug als MP4-Video speichern">'+icon('film')+'<span>Video</span></button>':''))
  $('#flyBtn').onclick=fly;if($('#videoBtn'))$('#videoBtn').onclick=video
 }
 return {fly,video,path,close,get player(){return play}}
})()
