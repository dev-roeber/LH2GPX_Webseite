'use strict'
/* LH2GPX · Mitteilungen des Kontos: Rückblick, Monatsbericht, Importe und Meldungen der Apps. Server, Website und Geräte haben
   dieselbe Liste (docs/SYNC-API.md): Was hier gelesen oder verworfen wird, ist es auch auf dem Handy, und umgekehrt.
   Die Glocke steht nur in der Kopfzeile, solange etwas ungelesen ist. Alle Mitteilungen: Schnellsuche → Mitteilungen. */
const Notices=(()=>{
 const SIGN={memory:'clock',month:'calendar',import:'plus',recording:'record',autostart:'play'}
 let list=[],last=0,epoch=0
 const signed=()=>typeof Cloud!=='undefined'&&Cloud.state()==='account'
 const shown=()=>list.filter(n=>!n.dismissed&&Date.parse(n.due)<=Date.now()),day=()=>new Date().toLocaleDateString('sv')
 async function sync(notices=[]){
  if(!signed())return false
  const my=++epoch,tz=Intl.DateTimeFormat().resolvedOptions().timeZone||'UTC'
  const r=await fetch('/api/v1/settings?tz='+encodeURIComponent(tz),{method:'POST',headers:{'X-Web1':'1','Content-Type':'application/json'},body:JSON.stringify({notices}),cache:'no-store'})
  if(!r.ok)return false
  const d=await r.json();if(my!==epoch||!signed()||!Array.isArray(d?.notices))return true
  list=d.notices;last=Date.now()
  if(list.some(n=>n.key==='memory:'+day()&&n.read))Memory.handled()
  bell();if($('#noticeList'))draw();return true
 }
 /* Sofort zeigen, dann senden. Ohne Netz bleibt es beim nächsten Abgleich beim Stand des Servers. */
 function mark(keys,what='read'){
  const hit=list.filter(n=>keys.includes(n.key)&&!n[what]);if(!hit.length)return
  for(const n of hit){n.read=true;n[what]=true}
  bell();for(let i=0;i<hit.length;i+=50)sync(hit.slice(i,i+50).map(n=>({key:n.key,[what]:true}))).catch(()=>{})
 }
 function bell(){
  const n=shown().filter(x=>!x.read).length,at=$('#quick');let b=$('#noticeBell')
  if(!n||!at)return b?.remove()
  if(!b){at.insertAdjacentHTML('beforebegin','<button type="button" id="noticeBell" class="ui-btn ui-btn--secondary ui-btn--icon icon">'+icon('bell')+'<b aria-hidden="true" translate="no"></b></button>');b=$('#noticeBell');b.onclick=open}
  b.querySelector('b').textContent=n>9?'9+':n;b.title=n===1?'1 neue Mitteilung':n+' neue Mitteilungen';b.setAttribute('aria-label',b.title)
 }
 function draw(){
  const rows=shown(),el=$('#noticeList');if(!el)return
  el.innerHTML=rows.length?rows.map(n=>'<li class="'+(n.read?'':'is-new')+'"><button type="button" class="item" data-key="'+esc(n.key)+'">'+icon(SIGN[n.kind]||'bell')+'<span><b>'+esc(n.title)+'</b><small>'+esc(n.body)+'</small><small>'+date(new Date(n.due).toLocaleDateString('sv'))+'</small></span></button><button type="button" class="ui-btn ui-btn--secondary ui-btn--icon icon" data-drop="'+esc(n.key)+'" aria-label="Mitteilung entfernen" title="Entfernen">'+icon('close')+'</button></li>').join(''):'<li><p class="muted">Keine Mitteilungen.</p></li>'
  $('#noticeAll').hidden=rows.length<2
 }
 function open(){
  show('Mitteilungen','<ul id="noticeList"></ul><button type="button" class="ui-btn ui-btn--secondary" id="noticeAll" hidden>Alle entfernen</button><p class="muted">Gilt auch für die App auf deinem Handy: Was du hier liest oder entfernst, ist dort ebenfalls erledigt.</p>')
  draw();$('#noticeAll').onclick=()=>{mark(shown().map(n=>n.key),'dismissed');draw()}
  $('#noticeList').onclick=e=>{
   const b=e.target.closest('button');if(!b)return
   if(b.dataset.drop){mark([b.dataset.drop],'dismissed');return draw()}
   const n=list.find(x=>x.key===b.dataset.key);if(!n)return
   mark([n.key]);const [what,to]=(n.link||'').split('=')
   if(what==='day'&&/^\d{4}-\d\d-\d\d$/.test(to)){modal.close();DaysPage.open(to)}
   else if(what==='month'&&/^\d{4}-\d\d$/.test(to)){modal.close();location.hash='monat='+to}
   else if(what==='import'){modal.close();location.hash='mehr'}
   else draw()
  }
 }
 const refresh=()=>{if(signed()&&document.visibilityState==='visible'&&Date.now()-last>300000)sync().catch(()=>{})}
 document.addEventListener('visibilitychange',refresh)
 document.addEventListener('lh2gpx:cloud',e=>{if(e.detail?.state==='account')refresh();else if(!signed()&&list.length){epoch++;list=[];last=0;bell()}})
 return {open,mark,sync,signed,seenMemory:()=>mark(['memory:'+day()])}
})()
