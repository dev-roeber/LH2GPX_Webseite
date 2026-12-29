'use strict'
/* LH2GPX · Ortssuche auf der Karte.
   1. Deine eigenen Orte, 2. weltweites Verzeichnis places.json (GeoNames, im Browser durchsucht),
   3. Adressen in Deutschland über den eigenen Server, 4. Adressen weltweit über unseren Server bei Photon (komoot),
   nur wenn 1 bis 3 nicht alle Suchwörter treffen. Anbieter sehen weder Konto noch IP-Adresse noch Kartenausschnitt. */
const PlaceFind=(()=>{
 const fold=s=>{
  s=String(s??'').toLowerCase()
  if(!/^[a-z0-9 ]*$/.test(s))s=s.replace(/ß/g,'ss').normalize('NFD').replace(/\p{M}/gu,'').replace(/[^\p{L}\p{N}]+/gu,' ')
  return s.trim().replace(/ +/g,' ')
 }
 // „53.14, 8.21“, „53,14 8,21“ oder „53.14 N 8.21 O“
 const coords=q=>{
  const m=/^\s*([-+]?\d{1,2}[.,]\d+)\s*°?\s*([NS])?\s*[,;\s]\s*([-+]?\d{1,3}[.,]\d+)\s*°?\s*([EOW])?\s*$/i.exec(q);if(!m)return null
  const lat=parseFloat(m[1].replace(',','.'))*(/s/i.test(m[2]||'')?-1:1),lon=parseFloat(m[3].replace(',','.'))*(/w/i.test(m[4]||'')?-1:1)
  return Math.abs(lat)<=90&&Math.abs(lon)<=180?{name:lat.toFixed(5)+', '+lon.toFixed(5),detail:'Koordinaten',lat,lon,kind:'x'}:null
 }
 const lands=(()=>{const known={};let names;try{names=new Intl.DisplayNames('de',{type:'region'})}catch{}
  return cc=>known[cc]??=(()=>{try{return names?.of(cc)||cc}catch{return cc}})()})()
 const parse=data=>{
  const rows=data.places.split('\n')
  // Suchtext je Zeile: jeder Name beginnt mit Leerzeichen und endet mit |
  return {rows,keys:rows.map(r=>{const c=r.split('|');return ' '+fold(c[0])+'|'+(c[6]?c[6].split(';').map(a=>' '+fold(a)+'|').join(''):'')})}
 }
 const row=r=>{const c=r.split('|');return {name:c[0],detail:[c[2],lands(c[1])].filter(Boolean).join(', '),lat:+c[3],lon:+c[4],kind:c[5]}}
 /* Rang 0: ganzer Name, 1: Name beginnt so, 2: ein Wort beginnt so, 3: alle Wörter kommen vor (auch in Land und Region).
    Innerhalb eines Rangs bleibt die Reihenfolge der Datei, wichtige Orte zuerst. */
 function find(index,query,limit=8){
  const f=fold(query);if(f.length<2)return []
  const words=f.split(' '),out=[[],[],[],[]],first=' '+words[0]
  for(let i=0;i<index.keys.length;i++){
   const k=index.keys[i];if(!k.includes(first))continue
   let rank
   if(k.includes('| '+f+'|')||k.startsWith(' '+f+'|'))rank=0
   else if(k.startsWith(' '+f)||k.includes('| '+f))rank=1
   else if(k.includes(' '+f))rank=2
   else if(words.length>1){const c=index.rows[i].split('|'),all=k+' '+fold(c[2]+' '+lands(c[1])+' '+c[1]);if(words.every(w=>all.includes(' '+w)))rank=3}
   if(rank!=null&&out[rank].length<limit)out[rank].push(i)
  }
  return out.flatMap((list,rank)=>list.map(i=>({...row(index.rows[i]),rank}))).slice(0,limit)
 }
 // Trifft schon ein Treffer alle Suchwörter, muss niemand außerhalb gefragt werden.
 const covered=(query,hits)=>{const words=fold(query).split(' ');return hits.some(h=>h.rank<=3||(t=>words.every(w=>t.includes(' '+w)))(' '+fold(h.name+' '+h.detail)))}
 function merge(lists,limit=9){
  const out=[]
  for(const h of lists.flat()){
   if(out.length>=limit)break
   if(!out.some(o=>fold(o.name)===fold(h.name)&&Math.abs(o.lat-h.lat)<.05&&Math.abs(o.lon-h.lon)<.08))out.push(h)
  }
  return out
 }
 return {fold,coords,parse,find,covered,merge}
})()
if(typeof module!=='undefined'&&module.exports)module.exports=PlaceFind
else globalThis.PlaceTool=(()=>{
 const button=document.querySelector('#placeFind'),KINDS={own:'Dein Ort',s:'Ort',b:'Berg',p:'Pass',i:'Insel',w:'Gewässer',n:'Landschaft',f:'Flughafen',o:'Sehenswürdigkeit',h:'Bahnhof',a:'Adresse',x:''}
 const ZOOM={own:16,s:11.5,b:13,p:13.5,i:9.5,w:10,n:9.5,f:13,o:16,h:16,a:16.5,x:15}
 let box=null,index=null,loading=null,broken=false,mark=null,job=null,timer=0,hits=[],active=0,world=[],near=[],wide=[],asked='',busy=false,trouble=false,picked=null
 const q=s=>box.querySelector(s),input=()=>q('input')
 const account=()=>Cloud.state()==='account'
 const load=()=>loading??=fetch('places.json',{signal:AbortSignal.timeout(30000)}).then(r=>{if(!r.ok)throw Error(r.status);return r.json()}).then(d=>{index=PlaceFind.parse(d);broken=false}).catch(e=>{console.warn(e);broken=true;loading=null}).finally(()=>{if(box&&!picked)update()})
 const own=text=>MapTools.searchPlaces(current().filter(r=>r.kind==='visit'&&!PLACES[modeKey(r.name)]),text).slice(0,3).map(p=>({...p,kind:'own',detail:p.count===1?'Ein Besuch':num(p.count,0)+' Besuche'}))
 async function ask(text,my,all){
  const c=map.getCenter(),at=!all&&map.getZoom()>=7?'&lat='+c.lat.toFixed(2)+'&lon='+(((c.lng+540)%360+360)%360-180).toFixed(2):''
  const res=await fetch('/api/v1/tracks?place='+encodeURIComponent(text)+(all?'&wide=true':at),{credentials:'same-origin',cache:'no-store',headers:{'X-Web1':'1'},signal:AbortSignal.any?AbortSignal.any([my.signal,AbortSignal.timeout(9000)]):my.signal})
  if(!res.ok)throw Error(String(res.status))
  const list=await res.json();return Array.isArray(list)?list.filter(h=>h?.name):[]
 }
 function update(){
  const text=input().value.trim(),point=PlaceFind.coords(text)
  world=index&&!point?PlaceFind.find(index,text):[]
  const list=point?[point]:text.length<2?[]:PlaceFind.merge([own(text),world.filter(h=>h.rank<2).slice(0,3),near,wide,world])
  // Kommen Adressen nach, bleibt ein mit den Pfeiltasten gewählter Treffer gewählt.
  const keep=active>0&&hits[active];hits=list;active=Math.max(0,keep?hits.findIndex(h=>h.name===keep.name&&h.lat===keep.lat):0);draw(text)
 }
 function draw(text){
  const list=q('[role=listbox]')
  list.innerHTML=hits.map((h,i)=>'<li role="option" id="pf-'+i+'" data-pf="'+i+'" aria-selected="'+(i===active)+'">'+icon(h.kind==='a'?'route':h.kind==='b'||h.kind==='p'?'mountain':h.kind==='own'?'home':'pin')+'<span><b>'+esc(h.name)+'</b><small>'+esc([KINDS[h.kind],h.detail].filter(Boolean).join(' · '))+'</small></span></li>').join('')
  list.hidden=!hits.length
  input().setAttribute('aria-expanded',String(!!hits.length));hits.length?input().setAttribute('aria-activedescendant','pf-'+active):input().removeAttribute('aria-activedescendant')
  const more=account()&&text.length>=3&&asked!==text&&!busy&&!PlaceFind.coords(text)
  q('[data-pf-wide]').hidden=!more
  q('[data-pf-text]').textContent=busy?'Suche …':text.length<2?'Stadt, Adresse, Berg, Sehenswürdigkeit oder Koordinaten.':
   !index&&!broken&&!hits.length?'Ortsverzeichnis wird geladen …':
   (hits.length?(hits.length===1?'Ein Treffer':hits.length+' Treffer'):'Nichts gefunden')+'.'+(trouble?' Adressen sind gerade nicht erreichbar.':broken?' Das Ortsverzeichnis ist gerade nicht erreichbar.':!account()?' Mit Konto findest du auch Adressen.':'')
 }
 async function remote(text,force){
  job?.abort();const my=job=new AbortController();busy=true;trouble=false;draw(text)
  try{
   if(!force){try{const list=await ask(text,my);if(job!==my)return;near=list}catch(e){if(job!==my)return;trouble=true}update()}
   if(force||text.length>=4&&!PlaceFind.covered(text,[...hits,...near,...world])){
    if(!force)await new Promise(ok=>setTimeout(ok,450))
    if(job!==my)return
    const list=await ask(text,my,true);if(job!==my)return
    wide=list;asked=text;trouble=false
   }
  }catch(e){if(job===my)trouble=true}
  if(job===my&&box){busy=false;update()}
 }
 function typed(){
  clearTimeout(timer);job?.abort();job=null;busy=trouble=false;near=[];wide=[];asked='';active=0;picked=null;q('[data-pf-done]').hidden=true
  const text=input().value.trim();update()
  if(account()&&text.length>=3&&!PlaceFind.coords(text))timer=setTimeout(()=>remote(text),250)
 }
 function pick(h){
  if(!h)return
  clearTimeout(timer);job?.abort();job=null;busy=false;picked=h
  mark?.remove();const pin=document.createElement('i');pin.className='rt-pin pf-pin';pin.setAttribute('aria-hidden','true')
  mark=new maplibregl.Marker({element:pin}).setLngLat([h.lon,h.lat]).addTo(map)
  const anim=cfg.motion&&!matchMedia('(prefers-reduced-motion: reduce)').matches,b=h.box
  const view=b&&b[2]>b[0]&&map.cameraForBounds([[b[0],b[1]],[b[2],b[3]]],{padding:overlayPadding(),maxZoom:16.5})
  map.stop();map.flyTo({center:view?.center||[h.lon,h.lat],zoom:view?.zoom??ZOOM[h.kind]??14,duration:anim?2200:0,essential:true})
  input().value=h.name;input().blur();input().setAttribute('aria-expanded','false');input().removeAttribute('aria-activedescendant')
  q('[role=listbox]').hidden=q('[data-pf-wide]').hidden=true;q('[data-pf-text]').textContent=[KINDS[h.kind],h.detail].filter(Boolean).join(' · ')
  q('[data-pf-done]').hidden=false;q('[data-pf-here]').hidden=!account();q('[data-pf-wiki]').hidden=h.kind==='own'||h.kind==='a'
 }
 function onKey(e){
  if(e.key==='Escape'&&!document.querySelector('dialog[open]'))return close()
  if(e.target!==input())return
  if((e.key==='ArrowDown'||e.key==='ArrowUp')&&hits.length&&!picked){e.preventDefault();active=(active+(e.key==='ArrowDown'?1:-1)+hits.length)%hits.length;draw(input().value.trim());q('#pf-'+active)?.scrollIntoView({block:'nearest'})}
  if(e.key==='Enter'&&!e.isComposing){e.preventDefault();if(hits.length)pick(hits[active]);else if(account()&&input().value.trim().length>=3){clearTimeout(timer);remote(input().value.trim(),true)}}
 }
 function open(){
  if(box)return close()
  if(ReliefTool.active())ReliefTool.close()
  HereTool.close()
  box=document.createElement('section');box.className='pf-box';box.setAttribute('role','search');box.setAttribute('aria-label','Ort suchen')
  box.innerHTML='<div class="pf-head">'+icon('search')+'<input type="search" role="combobox" aria-label="Ort oder Adresse suchen" aria-autocomplete="list" aria-controls="pfList" aria-expanded="false" placeholder="Ort oder Adresse, weltweit" autocomplete="off" autocapitalize="off" spellcheck="false" enterkeyhint="search" maxlength="120"><button type="button" class="ui-btn icon" data-pf-x aria-label="Suche schließen">'+icon('close')+'</button></div>'+
   '<ul id="pfList" role="listbox" aria-label="Treffer" hidden></ul><button type="button" class="ui-btn ui-btn--sm" data-pf-wide hidden>Adressen weltweit suchen</button>'+
   '<p role="status" data-pf-text></p><div data-pf-done hidden><button type="button" class="ui-btn ui-btn--sm" data-pf-here>Wann war ich hier?</button><button type="button" class="ui-btn ui-btn--sm" data-pf-wiki>Wissen zum Ort</button></div><small class="pf-src">Orte: GeoNames · Adressen: © OpenStreetMap, Photon</small>'
  document.querySelector('#geo').append(box);button.setAttribute('aria-pressed','true')
  input().oninput=typed
  box.onpointerdown=e=>{if(e.target.closest('[data-pf]'))e.preventDefault()} // Tastatur erst beim Auswählen schließen
  box.onclick=e=>{
   const t=e.target,item=t.closest('[data-pf]')
   if(t.closest('[data-pf-x]'))close();else if(item)pick(hits[+item.dataset.pf]);else if(t.closest('[data-pf-wide]'))remote(input().value.trim(),true)
   else if(t.closest('[data-pf-wiki]')){const p=picked;close();MapTools.use('wiki',{lat:p.lat,lon:p.lon,name:p.kind==='x'?'':p.name})}
   else if(t.closest('[data-pf-here]')){const p=picked;close();HereTool.open();HereTool.at([p.lat,p.lon])}
  }
  addEventListener('keydown',onKey);hits=[];near=[];wide=[];asked='';picked=null;load();update();input().focus({preventScroll:true})
 }
 function close(){
  if(!box)return
  clearTimeout(timer);job?.abort();job=null;busy=false;mark?.remove();mark=null;removeEventListener('keydown',onKey)
  box.remove();box=null;button.setAttribute('aria-pressed','false');button.focus({preventScroll:true})
 }
 button.onclick=open;addEventListener('hashchange',close)
 return {open,close,active:()=>!!box}
})()
