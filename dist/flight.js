'use strict'
/* LH2GPX · Kameraflug und Video (Phase 3).
   „Flug“: die Kamera folgt dem gewählten Weg schräg von hinten, Spur und Kometenschweif laufen mit.
   „Video“: derselbe Flug Bild für Bild (wartet auf geladene Kacheln) → MP4 per WebCodecs + mediabunny,
   mit Namensnennung der Kartendienste im Bild. Ohne WebCodecs/H.264 bleibt der Knopf verborgen. */
const Flight=(()=>{
 const rad=Math.PI/180,FPS=30
 let job=0,busy=false
 const calm=()=>matchMedia('(prefers-reduced-motion: reduce)').matches
 const tier=()=>typeof Tier==='object'?Tier.level():2
 function hav(a,b){const dLa=(b[0]-a[0])*rad,dLo=(b[1]-a[1])*rad,s=Math.sin(dLa/2)**2+Math.cos(a[0]*rad)*Math.cos(b[0]*rad)*Math.sin(dLo/2)**2;return 12742e3*Math.asin(Math.sqrt(s))}
 function brg(a,b){const y=Math.sin((b[1]-a[1])*rad)*Math.cos(b[0]*rad),x=Math.cos(a[0]*rad)*Math.sin(b[0]*rad)-Math.sin(a[0]*rad)*Math.cos(b[0]*rad)*Math.cos((b[1]-a[1])*rad);return (Math.atan2(y,x)/rad+360)%360}
 // Kamerapfad: Position aus der Zeitachse, Blickrichtung ein Stück voraus, Peilung weich geglättet.
 function path(){
  const total=series.d?.at(-1)||1,km=total/1000
  const o=k=>typeof MX==='object'&&MX.opt?MX.opt(k):'mid',secs=Math.max(8,Math.min(70,(8+km*1.2)*({short:.6,mid:1,long:1.7}[o('flyLen')]||1))),n=Math.round(secs*FPS)
  const preset=o('camPreset')||'oblique'
  const presetZoom={flat:-.3,bird:-.6,oblique:0,chase:.5}[preset]||0
  const presetPitch=tier()>0?({flat:0,bird:38,oblique:60,chase:72}[preset]??60):0
  const zoom=(km>60?12.6:km>20?13.6:km>6?14.6:15.4)+({near:.8,mid:0,far:-1.2}[o('flyDist')]||0)+presetZoom
  const pos=[],look=[]
  for(let i=0;i<=n;i++){const f=i/n,p=series.at(f).p,q=series.at(Math.min(1,f+.02)).p;pos.push(p);look.push(q)}
  let b=null;const cams=[],pad=frame()
  for(let i=0;i<=n;i++){
   let p=pos[i];for(let k=i-1;!p&&k>=0;k--)p=pos[k];if(!p)continue
   const q=look[i]||p,raw=hav(p,q)>3?brg(p,q):b??0
   if(b==null)b=raw;else{let d=((raw-b+540)%360)-180;b=(b+d*.06+360)%360}
   cams.push({f:i/n,center:ll(nearMap(p)),bearing:b,zoom,pitch:presetPitch,padding:pad})
  }
  return cams
 }
 // Sichtbarer Kartenbereich (mobil liegt die Karte teils unter Kopfzeile und Zeitachse): Läufer ins untere Drittel.
 function frame(){
  const el=map.getContainer(),r=el.getBoundingClientRect(),h=el.clientHeight,pl=$('#player')?.getBoundingClientRect()
  const top=Math.max(r.top,$('.mapbar')?.getBoundingClientRect().bottom||0,0)-r.top,bot=Math.min(r.bottom,innerHeight,pl?.height?pl.top:Infinity)-r.top
  if(bot-top<120)return {top:0,bottom:0,left:0,right:0}
  const want=top+(bot-top)*.62,b=Math.max(0,h-bot),t=Math.max(0,Math.min(h-b-60,2*want-bot))
  return {top:t,bottom:b,left:0,right:0}
 }
 function lock(on){busy=on;for(const id of ['flyBtn','videoBtn'])$('#'+id)?.classList.toggle('busy',on);for(const b of all('#player .ui-btn,#play,#seek'))if(!['flyBtn','videoBtn'].includes(b.id))b.disabled=on}
 async function prepare(){
  if(!replay)return null
  stop();followTime.setAttribute('aria-pressed','false')
  if(tier()>0&&typeof MX==='object'&&$('#tilt')?.getAttribute('aria-pressed')!=='true')await MX.setTilt(true)
  return path()
 }
 async function fly(){
  if(busy){job++;return}
  const cams=await prepare();if(!cams?.length)return
  const id=++job;lock(true);$('#flyBtn').setAttribute('aria-pressed','true')
  const ms=calm()?0:cams.length/FPS*1000,t0=performance.now()
  cam(cams[0])
  await new Promise(done=>{
   const step=now=>{
    if(id!==job)return done()
    const f=ms?Math.min(1,(now-t0)/ms):1,c=cams[Math.min(cams.length-1,Math.round(f*(cams.length-1)))]
    cam(c);seek(c.f)
    if(f<1)requestAnimationFrame(step);else done()
   }
   requestAnimationFrame(step)
  })
  lock(false);$('#flyBtn').setAttribute('aria-pressed','false')
 }
 const idle=()=>new Promise(ok=>{if(map.loaded()&&map.areTilesLoaded())return ok();const t=setTimeout(ok,4000);map.once('idle',()=>{clearTimeout(t);ok()})})
 // Mit Gelände: Kamerazentrum auf Geländehöhe legen, sonst läuft der Marker oben aus dem Bild.
 const cam=c=>{let e=null;try{e=map.getTerrain?.()?map.queryTerrainElevation(c.center):null}catch{};map.jumpTo(e!=null?{...c,elevation:e}:c)}
 const grab=draw=>new Promise(ok=>{map.once('render',()=>{draw();ok()});map.triggerRepaint()})
 async function video(){
  if(busy){job++;return}
  if(!('VideoEncoder' in window))return say('Dein Browser kann keine Videos erzeugen. Versuch es mit Chrome, Edge oder Safari 17+.')
  const cams=await prepare();if(!cams?.length)return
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
 return {fly,video,path}
})()
