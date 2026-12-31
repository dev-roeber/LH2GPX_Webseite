'use strict'
/* LH2GPX · „Heute vor einem Jahr“: kleine Karte über der Landkarte mit dem gleichen Datum aus einem früheren Jahr,
   als 3D-Relief mit dem Wetter von damals und einem Foto des Tages. Auswahl: Rhythm.memories.
   Geschlossen oder angesehen heißt: für heute erledigt (localStorage lh2gpx-memory, nur auf diesem Gerät).
   Die Wege kommen schon ohne Privatzonen vom Server. */
const Memory=(()=>{
 const KEY='lh2gpx-memory',WORD=['','einem Jahr','zwei Jahren','drei Jahren','vier Jahren','fünf Jahren','sechs Jahren','sieben Jahren','acht Jahren','neun Jahren','zehn Jahren','elf Jahren','zwölf Jahren'],H={'X-Web1':'1'}
 const D={close:'M6 6l12 12M18 6 6 18'}
 let el=null,list=[],at=0,key='',scene=null,url='',epoch=0
 const read=()=>{try{return {done:'',seen:[],...JSON.parse(localStorage.getItem(KEY)||'{}')}}catch{return {done:'',seen:[]}}}
 const today=()=>{const t=new Date();return cfg.timezone==='local'?t.getFullYear()+'-'+String(t.getMonth()+1).padStart(2,'0')+'-'+String(t.getDate()).padStart(2,'0'):t.toISOString().slice(0,10)}
 const title=m=>(m.near?'Um diese Zeit vor ':'Heute vor ')+(WORD[m.ago]||m.ago+' Jahren')
 const tracks=d=>d.items.filter(r=>r.kind==='track'&&r.pts.length>1).sort((a,b)=>(a.start??0)-(b.start??0))
 function clear(){epoch++;scene?.dispose();scene=null;if(url)URL.revokeObjectURL(url);url=''}
 function remove(){clear();el?.remove();el=null;key=''}
 function done(told){
  if(!told)Notices.seenMemory()
  const s=read(),m=list[at];try{localStorage.setItem(KEY,JSON.stringify({done:today(),seen:m?.near?[...s.seen,m.d.day].slice(-30):s.seen}))}catch{}
  key='done|'+today();clear();el?.remove();el=null
 }
 /* Erst zeigen, wenn alle Jahre da sind: Das gleiche Datum liegt immer in einem älteren Jahr. */
 function update(){
  if(key==='done|'+today())return
  if(cfg.memory===false||!records.length||!Cloud.complete()||$('#karte').hidden||scope?.includes('..')||document.documentElement.classList.contains('landing-mode')||innerHeight<520)return remove()
  const now=today(),s=read();if(s.done===now)return remove()
  const next=Rhythm.memories(days,now,s.seen),sig=[now,cfg.unit,...next.map(m=>m.d.day+':'+m.d.m)].join('|')
  if(!next.length)return remove();if(sig===key&&el?.isConnected)return
  const open=list[at]?.d.day;list=next;at=Math.max(0,list.findIndex(m=>m.d.day===open));key=sig;build()
 }
 function build(){
  clear();const fresh=!el
  if(!el){el=document.createElement('section');el.id='memory';el.className='chrome';el.setAttribute('aria-labelledby','memTitle');$('#geo').append(el)}
  el.classList.toggle('is-new',fresh)
  el.innerHTML='<div class="mem-stage"></div><div class="mem-text"><h2 id="memTitle"></h2><p></p>'+(list.length>1?'<div class="mem-years" role="group" aria-label="Jahr wählen">'+list.slice(0,6).map((m,i)=>'<button type="button" data-i="'+i+'">'+m.d.day.slice(0,4)+'</button>').join('')+'</div>':'')+
   '<div class="mem-do"><button type="button" class="ui-btn ui-btn--primary ui-btn--sm" data-do="day">Ansehen</button>'+(mapOff?'':'<button type="button" class="ui-btn ui-btn--secondary ui-btn--sm" data-do="film">'+icon('play')+'Film</button>')+'</div></div>'+
   '<button type="button" class="mem-close" data-do="close" aria-label="Rückblick für heute schließen" title="Für heute schließen"><svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="'+D.close+'"/></svg></button>'
  el.onclick=e=>{
   const b=e.target.closest('button');if(!b)return
   if(b.dataset.i)return fill(+b.dataset.i)
   const what=b.dataset.do,d=list[at]?.d;if(!what||!d)return
   done()
   if(what==='day')DaysPage.open(d.day)
   else if(what==='film')Trips.play(tracks(d).sort((a,b)=>b.m-a.m)[0],'film')
   else $('#dayStrip .ds-cal')?.focus({preventScroll:true})
  }
  fill(at)
 }
 function fill(i){
  clear();at=i;const my=epoch,m=list[i],d=m.d,rows=tracks(d),join=ReliefView.join(rows),stage=el.querySelector('.mem-stage')
  el.querySelector('h2').textContent=title(m)
  const wd=new Date(d.day+'T12:00Z').toLocaleDateString('de-DE',{weekday:'short',timeZone:'UTC'})
  el.querySelector('p').textContent=[wd+', '+date(d.day),dist(d.m),d.ele!==false&&d.up>=50?num(d.up,0)+' m Aufstieg':''].filter(Boolean).join(' · ')
  for(const b of el.querySelectorAll('[data-i]'))b.setAttribute('aria-pressed',+b.dataset.i===i)
  // Nach dem Verwerfen eines Reliefs ist dessen Zeichenfläche verbraucht: je Tag eine neue.
  stage.innerHTML='<canvas aria-hidden="true"></canvas><span class="mem-wx" hidden></span>'
  try{scene=Scene3D.mount(stage.querySelector('canvas'),join.pts,{cuts:join.cuts,key:join.pts,dem:()=>cfg.realTerrain!==false&&navigator.onLine})}catch(e){console.warn(e)}
  const sc=scene;if(sc){const dress=()=>ReliefView.dress(sc,()=>{},512);dress();ReliefView.tag(sc,join.pts,[stage.querySelector('.mem-wx')]);sc.onReal=()=>{if(my===epoch)dress()}}
  const mid=join.pts[join.pts.length>>1]
  if(cfg.weather3d!==false&&Wx.allowed()&&mid[2]!=null)Wx.at(mid[0],mid[1],mid[2]).then(w=>{if(my!==epoch)return;sc?.setWeather(w);const t=stage.querySelector('.mem-wx');t.hidden=false;t.innerHTML=icon(w.kind==='clear'?'sun':'cloud')+(w.temp!=null?'<b>'+num(w.temp,0)+' °C</b>':'')+'<span>'+esc(w.label)+'</span>'}).catch(()=>{})
  photo(d,stage,my)
 }
 async function photo(d,stage,my){
  try{
   const r=await fetch('/api/v1/photos?day='+d.day,{headers:H,cache:'no-store'});if(!r.ok||my!==epoch)return
   const p=(await r.json())[0];if(!p||my!==epoch)return
   const q=await fetch('/api/v1/photos/'+p.id,{headers:H});if(!q.ok)return
   const b=await q.blob();if(my!==epoch)return
   url=URL.createObjectURL(b);const i=new Image();i.className='mem-photo';i.alt='Foto vom '+date(d.day);i.src=url;stage.append(i)
  }catch(e){console.warn(e)}
 }
 const draw=drawMap;drawMap=function(...a){const out=draw.apply(this,a);try{update()}catch(e){console.warn(e)}return out}
 // Auf einem anderen Gerät schon angesehen.
 const handled=()=>{if(read().done!==today())done(true)}
 return {update,title,handled}
})()
