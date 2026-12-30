'use strict'
/* Tagesleiste auf der Karte: seitlich wischbare Tage + Kalender zum Springen.
   Nutzt die globalen days/scope/selected/drawMap aus web.js/geo.js. */
;(()=>{
 const geo=$('#geo');if(!geo)return
 const el=document.createElement('div');el.id='dayStrip';el.className='chrome';el.setAttribute('role','region');el.setAttribute('aria-label','Tage');el.hidden=true
 el.innerHTML='<button class="ds-cal" type="button" aria-label="Kalender öffnen" title="Kalender">'+icon('calendar')+'</button><div class="ds-list" role="listbox" aria-label="Tag wählen"></div>'
 $('.mapbar').after(el)
 const list=el.querySelector('.ds-list'),WD=['So','Mo','Di','Mi','Do','Fr','Sa'],MON=['Januar','Februar','März','April','Mai','Juni','Juli','August','September','Oktober','November','Dezember']
 const km=m=>m>0?(m>=1e4?Math.round(m/1e3):num(m/1e3,1))+(cfg.unit==='mi'?'':' km'):''
 const kmOf=d=>cfg.unit==='mi'?(d.m>0?num(d.m/1609.344,1)+' mi':''):km(d.m)
 const go=day=>{if(day===scope)return;scope=day;selected=null;visibleCount=30;drawMap()}
 // Oberkante folgt der (umbrechenden) Kartenleiste
 const place=()=>{const b=$('.mapbar');el.style.top=(b.offsetTop+b.offsetHeight+8)+'px'}
 // Wetter und Regenradar beginnen unter der untersten sichtbaren Leiste
 const below=()=>{const b=$('.mapbar'),low=el.offsetHeight?el:b;geo.style.setProperty('--mx-top',low.offsetTop+low.offsetHeight+10-64+'px')}
 const bars=new ResizeObserver(()=>{place();below()});bars.observe($('.mapbar'));bars.observe(el)
 Fold.add(el,{key:'days',name:'Tagesleiste',icon:'calendar'})
 // Die Werkzeuge rollen in einer eigenen Spur, der Knopf zum Einklappen bleibt daneben stehen und verdeckt nichts.
 const lane=document.createElement('div');lane.className='mb-lane';lane.append(...$('.mapbar').children);$('.mapbar').append(lane)
 Fold.add($('.mapbar'),{key:'tools',name:'Werkzeugleiste',icon:'layers'})
 let sig=''
 function render(){
  const ds=dated().slice().reverse()
  el.hidden=ds.length<2;if(el.hidden)return
  place()
  const key=ds.length+'|'+ds[0].day+'|'+ds.at(-1).day+'|'+scope+'|'+cfg.unit
  if(key===sig)return;sig=key
  let html='<button class="ds-day ds-all" role="option" aria-selected="'+!scope+'" data-day=""><small>Zeitraum</small><b>Alle</b></button>',lastM=''
  for(const d of ds){const t=new Date(d.day+'T12:00Z'),m=d.day.slice(0,7)
   if(m!==lastM){html+='<span class="ds-mon" aria-hidden="true">'+MON[t.getUTCMonth()].slice(0,3)+(t.getUTCFullYear()!==new Date().getFullYear()?' '+String(t.getUTCFullYear()).slice(2):'')+'</span>';lastM=m}
   html+='<button class="ds-day" role="option" aria-selected="'+(d.day===scope)+'" data-day="'+d.day+'" aria-label="'+esc(date(d.day)+(d.m>0?', '+dist(d.m):''))+'"><small>'+WD[t.getUTCDay()]+'</small><b>'+t.getUTCDate()+'</b><i>'+kmOf(d)+'</i></button>'}
  list.innerHTML=html
  const cur=list.querySelector('[aria-selected=true]:not(.ds-all)')
  requestAnimationFrame(()=>{if(cur)list.scrollLeft=cur.offsetLeft-list.clientWidth/2+cur.offsetWidth/2;else list.scrollLeft=list.scrollWidth;fade()})
 }
 // Abgeblendet wird nur an der Seite, an der noch Tage folgen.
 const fade=()=>{list.style.setProperty('--ds-l',list.scrollLeft>2?'10px':'0px');list.style.setProperty('--ds-r',list.scrollLeft+list.clientWidth<list.scrollWidth-2?'10px':'0px')}
 list.addEventListener('scroll',fade,{passive:true});new ResizeObserver(fade).observe(list)
 list.onclick=e=>{const b=e.target.closest('.ds-day');if(b)go(b.dataset.day||null)}
 list.onkeydown=e=>{if(e.key!=='ArrowLeft'&&e.key!=='ArrowRight')return;const bs=[...list.querySelectorAll('.ds-day')],i=bs.indexOf(document.activeElement);if(i<0)return;e.preventDefault();const n=bs[Math.max(0,Math.min(bs.length-1,i+(e.key==='ArrowRight'?1:-1)))];n.focus();go(n.dataset.day||null)}
 // Kalender
 el.querySelector('.ds-cal').onclick=()=>calendar((scope||dated()[0]?.day||new Date().toISOString()).slice(0,7))
 function calendar(month){
  const have=new Map(dated().map(d=>[d.day,d])),months=[...new Set(dated().map(d=>d.day.slice(0,7)))].sort()
  const [y,mo]=month.split('-').map(Number),first=new Date(Date.UTC(y,mo-1,1)),len=new Date(Date.UTC(y,mo,0)).getUTCDate(),lead=(first.getUTCDay()+6)%7
  const prev=months.filter(m=>m<month).at(-1),next=months.find(m=>m>month)
  let cells='<span class="cal-wd">Mo</span><span class="cal-wd">Di</span><span class="cal-wd">Mi</span><span class="cal-wd">Do</span><span class="cal-wd">Fr</span><span class="cal-wd">Sa</span><span class="cal-wd">So</span>'+'<span></span>'.repeat(lead)
  for(let i=1;i<=len;i++){const k=month+'-'+String(i).padStart(2,'0'),d=have.get(k)
   cells+=d?'<button class="cal-day" data-day="'+k+'" aria-pressed="'+(k===scope)+'" aria-label="'+esc(date(k)+(d.m>0?', '+dist(d.m):''))+'"><b>'+i+'</b><i>'+(d.m>0?km(d.m).replace(' km',''):'•')+'</i></button>':'<span class="cal-day is-empty">'+i+'</span>'}
  const n=months.filter(m=>m.startsWith(String(y))).length
  show('Tag wählen','<div class="cal-head"><button class="ui-btn ui-btn--secondary ui-btn--icon ui-btn--sm" data-m="'+(prev||'')+'" '+(prev?'':'disabled')+' aria-label="Früherer Monat mit Daten">&lsaquo;</button><div><b>'+MON[mo-1]+' '+y+'</b><small>'+[...have.keys()].filter(k=>k.startsWith(month)).length+' Tage mit Daten · '+n+(n===1?' Monat':' Monate')+' in '+y+'</small></div><button class="ui-btn ui-btn--secondary ui-btn--icon ui-btn--sm" data-m="'+(next||'')+'" '+(next?'':'disabled')+' aria-label="Späterer Monat mit Daten">›</button></div><div class="cal-grid">'+cells+'</div><div class="row wrap gap-s"><label class="cal-jump">Monat<input type="month" id="calMonth" value="'+month+'" min="'+(months[0]||'')+'" max="'+(months.at(-1)||'')+'"></label>'+(scope?'<button class="ui-btn ui-btn--secondary" id="calAll">Alle Tage</button>':'')+'</div>')
  for(const b of all('.cal-head [data-m]'))b.onclick=()=>b.dataset.m&&calendar(b.dataset.m)
  for(const b of all('.cal-day[data-day]'))b.onclick=()=>{close();go(b.dataset.day)}
  $('#calMonth').onchange=e=>{const v=e.target.value;if(!v)return;calendar(months.includes(v)?v:(months.find(m=>m>v)||months.at(-1)))}
  if($('#calAll'))$('#calAll').onclick=()=>{close();go(null)}
 }
 const _draw=drawMap;drawMap=async function(...a){const out=await _draw.apply(this,a);try{render()}catch(e){console.warn(e)}return out}
})()
