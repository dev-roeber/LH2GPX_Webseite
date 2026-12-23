'use strict'
/* LH2GPX · „Wann war ich hier?“: Tippen auf die Karte zeigt alle Tage an dieser Stelle, neueste zuerst.
   Gesucht wird im Webkonto über alle Jahre und alle Originalpunkte. Orte in Privatzonen bleiben ausgenommen. */
const HereTool=(()=>{
 const button=document.querySelector('#hereWhen'),SIZES=[50,100,250,1000]
 let box=null,point=null,mark=null,job=null,down=null,radius=100
 const host=()=>map.getContainer()
 const text=t=>{box.querySelector('[data-hw-text]').textContent=t}
 const zone=Intl.DateTimeFormat().resolvedOptions().timeZone||'UTC'
 const clock=d=>d.toLocaleTimeString('de-DE',{hour:'2-digit',minute:'2-digit'})
 const day=d=>d.toLocaleDateString('de-DE',{weekday:'short',day:'numeric',month:'short',year:'numeric'})
 /* Ein Fingertipp trifft etwa 24 Pixel genau. Weit herausgezoomt wird der Umkreis entsprechend größer. */
 const fitting=lat=>{const m=40075016*Math.cos(lat*Math.PI/180)/(512*2**map.getZoom())*24;return SIZES.find(s=>s>=m)||SIZES.at(-1)}
 function row(v){
  const a=clock(new Date(v.start)),b=clock(new Date(v.end)),full=b==='00:00'?'24:00':b
  const when=(a===b?a:a+'–'+full)+' Uhr'
  return '<li><button type="button" data-hw-day="'+esc(v.day)+'"><b>'+esc(day(new Date(v.day+'T12:00')))+'</b><span>'+esc(when+(v.seconds>=60?' · '+dur(v.seconds*1000):a===b?' · auf der Durchreise':''))+'</span>'+(v.name?'<small>'+esc(PLACES[modeKey(v.name)]||v.name)+'</small>':'')+'</button></li>'
 }
 async function search(){
  job?.abort();const my=job=new AbortController(),list=box.querySelector('[data-hw-list]')
  list.innerHTML='';text('Suche in allen Jahren …')
  try{
   const res=await fetch('/api/v1/tracks?lat='+point[0].toFixed(6)+'&lon='+point[1].toFixed(6)+'&radius='+radius+'&tz='+encodeURIComponent(zone),{credentials:'same-origin',cache:'no-store',headers:{'X-Web1':'1'},signal:AbortSignal.any?AbortSignal.any([my.signal,AbortSignal.timeout(20000)]):my.signal})
   if(!res.ok)throw Error(String(res.status))
   const found=await res.json();if(job!==my||!box)return
   if(!found.total)return text('Im Umkreis von '+radius+' m gibt es keine Aufzeichnung von dir.')
   const more=found.day_count-found.days.length,h=found.seconds/3600
   text((found.day_count===1?'An einem Tag hier':'An '+num(found.day_count,0)+' Tagen hier')+(h>=48?', zusammen '+num(h,0)+' Stunden':h>=1/60?', zusammen '+dur(h*36e5):'')+(found.day_count>1?'. Zuerst am '+day(new Date(found.first)):'')+'.'+(more>0?' Gezeigt werden die neuesten '+found.days.length+'.':''))
   list.innerHTML=found.days.map(row).join('');list.scrollTop=0
  }catch(e){if(job===my&&box)text(e.message==='401'?'Bitte melde dich neu an.':'Die Suche hat gerade nicht geklappt. Tippe noch einmal.')}
 }
 function at(p){
  point=p;radius=fitting(p[0]);box.querySelector('select').value=radius
  mark?.remove();const pin=document.createElement('i');pin.className='rt-pin';pin.setAttribute('aria-hidden','true')
  mark=new maplibregl.Marker({element:pin}).setLngLat([p[1],p[0]]).addTo(map);search()
 }
 // Wie bei „Höhe & Schnitt“: Klicks gehören dem Werkzeug, solange es offen ist. Ziehen bleibt Verschieben.
 const onDown=e=>{down=[e.clientX,e.clientY]}
 const onClick=e=>{
  if(!e.target.closest('.maplibregl-canvas-container')||e.target.closest('.maplibregl-marker'))return
  if(ReliefTool.active())return close()
  e.stopPropagation();if(down&&Math.hypot(e.clientX-down[0],e.clientY-down[1])>6)return
  const b=host().getBoundingClientRect(),c=map.unproject([e.clientX-b.left,e.clientY-b.top]);at([c.lat,((c.lng+540)%360+360)%360-180])
 }
 const onKey=e=>{if(e.key==='Escape'&&!document.querySelector('dialog[open]'))close()}
 function open(){
  if(box)return close()
  if(ReliefTool.active())ReliefTool.close()
  box=document.createElement('section');box.className='rt-box hw-box';box.setAttribute('aria-label','Wann war ich hier?')
  box.innerHTML='<div class="rt-head"><b>Wann war ich hier?</b><button type="button" class="ui-btn icon" data-hw="x" aria-label="Schließen">'+icon('close')+'</button></div><p role="status" data-hw-text>Tippe auf eine Stelle der Karte.</p><ul data-hw-list></ul>'+
   '<div class="rt-actions"><label>Umkreis <select>'+SIZES.map(s=>'<option value="'+s+'">'+(s<1000?s+' m':'1 km')+'</option>').join('')+'</select></label><button type="button" class="ui-btn ui-btn--sm" data-hw="mid">Kartenmitte nehmen</button></div>'
  document.querySelector('#geo').append(box);box.querySelector('select').value=radius
  box.querySelector('select').onchange=e=>{radius=+e.target.value;if(point)search()}
  box.onclick=e=>{
   const k=e.target.closest('[data-hw]')?.dataset.hw,d=e.target.closest('[data-hw-day]')?.dataset.hwDay
   if(k==='x')close();else if(k==='mid'){const c=map.getCenter();at([c.lat,c.lng])}else if(d){close();setRange(d+'..'+d)}
  }
  host().addEventListener('pointerdown',onDown,true);host().addEventListener('click',onClick,true);addEventListener('keydown',onKey)
  host().classList.add('rt-on');button.setAttribute('aria-pressed','true');box.querySelector('[data-hw="mid"]').focus({preventScroll:true})
 }
 function close(){
  if(!box)return
  job?.abort();job=null;mark?.remove();mark=null;point=null
  host().removeEventListener('pointerdown',onDown,true);host().removeEventListener('click',onClick,true);removeEventListener('keydown',onKey)
  host().classList.remove('rt-on');button.setAttribute('aria-pressed','false');box.remove();box=null;button.focus({preventScroll:true})
 }
 // Beispieldaten liegen nicht im Webkonto, deshalb gibt es den Knopf nur nach der Anmeldung.
 const show=()=>{button.hidden=Cloud.state()!=='account';if(button.hidden)close()}
 button.onclick=open;addEventListener('hashchange',close);document.addEventListener('lh2gpx:cloud',show);show()
 return {open,close,at,active:()=>!!box}
})()
