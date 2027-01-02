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
 // Kurzer Name des Zeitraums, den die Karte ohne gewählten Tag zeigt
 const periodShort=()=>{const r=cfg.range||'30';if(!r.includes('..'))return RANGES.find(x=>x[0]===r)?.[1]||'Eigener'
  const t=periodTitle();return /^\d{4}$/.test(t)?t:/^\D+ \d{4}$/.test(t)?t.slice(0,3)+' '+t.slice(-4):'Eigener'}
 function render(){
  const ds=dated().slice().reverse()
  el.hidden=ds.length<2;if(el.hidden)return
  place()
  const key=ds.length+'|'+ds[0].day+'|'+ds.at(-1).day+'|'+scope+'|'+cfg.unit+'|'+cfg.range
  if(key===sig)return;sig=key
  let html='<button class="ds-day ds-all" role="option" aria-selected="'+!scope+'" data-day=""><small>Zeitraum</small><b>'+periodShort()+'</b></button>',lastM=''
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
 // Kalender: Tag, ganzer Monat, ganzes Jahr oder ein Zeitraum aus zwei Tagen. Monatsname = Übersicht aller Monate.
 let from=null // null = Tag wählen, '' = ersten Tag des Zeitraums wählen, sonst der erste Tag
 const two=n=>String(n).padStart(2,'0'),local=t=>t.getFullYear()+'-'+two(t.getMonth()+1)+'-'+two(t.getDate())
 const end=m=>{const [y,n]=m.split('-').map(Number);return m+'-'+two(new Date(Date.UTC(y,n,0)).getUTCDate())}
 const named=m=>MON[+m.slice(5)-1]+' '+m.slice(0,4),count=n=>n+(n===1?' Tag mit Daten':' Tage mit Daten')
 const sumUp=ds=>count(ds.length)+(sum(ds,'m')>0?' · '+dist(sum(ds,'m')):'')
 // Vier Farbstufen: Tage fest bis 5, 15, 40 km und mehr (wie in den Apps), Monate als Anteil am stärksten Monat des Jahres
 const dayLevel=m=>m>4e4?4:m>15e3?3:m>5e3?2:1
 const level=(m,max)=>m>0&&max>0?Math.max(1,Math.ceil(m/max*4)):1
 const spanNow=()=>scope?[scope,scope]:(cfg.range||'').includes('..')?cfg.range.split('..'):null
 const head=(prev,next,mid,what)=>'<div class="cal-head"><button type="button" class="ui-btn ui-btn--secondary ui-btn--icon" data-step="-1" data-to="'+(prev||'')+'"'+(prev?'':' disabled')+' aria-label="'+(what==='y'?'Früheres Jahr':'Früherer Monat mit Daten')+'">‹</button>'+mid+'<button type="button" class="ui-btn ui-btn--secondary ui-btn--icon" data-step="1" data-to="'+(next||'')+'"'+(next?'':' disabled')+' aria-label="'+(what==='y'?'Späteres Jahr':'Späterer Monat mit Daten')+'">›</button></div>'
 // Blättern mit Knöpfen und Wischen; der Fokus bleibt auf dem gedrückten Knopf.
 function turn(open){
  const box=$('#calBox'),step=n=>{const b=box.querySelector('[data-step="'+n+'"]');if(!b.dataset.to)return;open(b.dataset.to);const same=$('#calBox [data-step="'+n+'"]');(same.disabled?$('#calTitle'):same).focus({preventScroll:true})}
  for(const b of box.querySelectorAll('[data-step]'))b.onclick=()=>step(b.dataset.step)
  const area=box.querySelector('.cal-swipe');let at=null
  area.addEventListener('touchstart',e=>{at=e.touches.length===1?[e.touches[0].clientX,e.touches[0].clientY]:null},{passive:true})
  area.addEventListener('touchend',e=>{if(!at)return;const t=e.changedTouches[0],x=t.clientX-at[0],y=t.clientY-at[1];at=null;if(Math.abs(x)>48&&Math.abs(x)>Math.abs(y)*1.6){e.preventDefault();step(x<0?'1':'-1')}})
 }
 // Pfeiltasten gehen durch Tage oder Monate, über und unter in ganzen Reihen
 function keys(sel,cols){
  const grid=$('#calBox '+sel);grid.onkeydown=e=>{const d={ArrowLeft:-1,ArrowRight:1,ArrowUp:-cols,ArrowDown:cols}[e.key];if(!d)return
   const all=[...grid.querySelectorAll('[data-i]')],i=+(e.target.closest('[data-i]')?.dataset.i??NaN);if(isNaN(i))return;e.preventDefault()
   const left=all.filter(b=>b.tagName==='BUTTON'&&(d>0?+b.dataset.i>=i+d:+b.dataset.i<=i+d));(d>0?left[0]:left.at(-1))?.focus()}
 }
 el.querySelector('.ds-cal').onclick=()=>{from=null;const r=spanNow(),ms=dated().map(d=>d.day.slice(0,7)),m=r&&ms.find(x=>x<=r[1].slice(0,7)&&x>=r[0].slice(0,7));calendar(m||ms[0]||local(new Date()).slice(0,7))}
 function calendar(month){
  const ds=dated(),have=new Map(ds.map(d=>[d.day,d])),months=[...new Set(ds.map(d=>d.day.slice(0,7)))].sort(),y=month.slice(0,4)
  const mine=ds.filter(d=>d.day.startsWith(month)),now=new Date(),today=local(now),yest=local(new Date(now.getFullYear(),now.getMonth(),now.getDate()-1))
  const lead=(new Date(month+'-01T12:00Z').getUTCDay()+6)%7,len=+end(month).slice(8),marked=from===null?spanNow():from?[from,from]:null
  let cells=['Mo','Di','Mi','Do','Fr','Sa','So'].map(d=>'<span class="cal-wd">'+d+'</span>').join('')+'<span></span>'.repeat(lead)
  for(let i=1;i<=len;i++){const k=month+'-'+two(i),d=have.get(k),on=marked&&k>=marked[0]&&k<=marked[1],edge=on&&(k===marked[0]||k===marked[1])
   const cls=['cal-day',d?'l'+dayLevel(d.m):'is-empty',k===today&&'is-today',on&&!edge&&'is-in'].filter(Boolean).join(' '),text='<b>'+i+'</b>'+(d?'<i>'+(d.m>0?kmOf(d).replace(/ (km|mi)$/,''):'•')+'</i>':'')
   cells+=d||from!==null?'<button type="button" class="'+cls+'" data-i="'+i+'" data-day="'+k+'" aria-pressed="'+!!edge+'"'+(k===today?' aria-current="date"':'')+' aria-label="'+esc(date(k)+(d&&d.m>0?', '+dist(d.m):''))+'">'+text+'</button>':'<span class="'+cls+'" data-i="'+i+'">'+text+'</span>'}
  const quick=[have.has(today)&&['day',today,'Heute'],have.has(yest)&&['day',yest,'Gestern'],ds[0]&&!have.has(today)&&!have.has(yest)&&['day',ds[0].day,'Letzter Tag'],['range','30','30 Tage'],['range','all','Alle']].filter(Boolean)
  const is=q=>q[0]==='day'?scope===q[1]:!scope&&(cfg.range||'30')===q[1]
  show(from===null?'Tag wählen':'Zeitraum wählen','<div id="calBox">'+
   (from===null?'<div class="cal-quick" role="group" aria-label="Schnellwahl">'+quick.map(q=>'<button type="button" class="seg" data-q="'+q[0]+'" data-v="'+q[1]+'" aria-pressed="'+is(q)+'">'+q[2]+'</button>').join('')+'</div>':'<p class="cal-hint" role="status">'+(from?'Jetzt den letzten Tag antippen.':'Tippe den ersten Tag an.')+(from?' <b>'+date(from)+'</b>':'')+'</p>')+
   head(months.filter(m=>m<month).at(-1),months.find(m=>m>month),'<button type="button" id="calTitle" title="Monat und Jahr wählen"><b>'+named(month)+'</b><small>'+sumUp(mine)+'</small></button>','m')+
   '<div class="cal-grid cal-swipe">'+cells+'</div><div class="cal-more">'+
   (from===null?'<button type="button" class="ui-btn ui-btn--secondary" data-span="'+month+'-01..'+end(month)+'">Ganzer '+named(month).split(' ')[0]+'</button><button type="button" class="ui-btn ui-btn--secondary" data-span="'+y+'-01-01..'+y+'-12-31">Ganzes Jahr '+y+'</button><button type="button" class="ui-btn ui-btn--secondary" id="calSpan">Zeitraum</button>':'<button type="button" class="ui-btn ui-btn--secondary" id="calBack">Abbrechen</button>')+'</div></div>')
  turn(calendar);keys('.cal-grid',7)
  $('#calTitle').onclick=()=>overview(y)
  for(const b of all('#calBox .cal-day[data-day]'))b.onclick=()=>{const k=b.dataset.day
   if(from===null){close();go(k);return}
   if(!from){from=k;calendar(month);$('#calBox [data-day="'+k+'"]').focus({preventScroll:true});return}
   const r=[from,k].sort();from=null;close();setRange(r.join('..'))}
  for(const b of all('#calBox [data-q]'))b.onclick=()=>{close();b.dataset.q==='day'?go(b.dataset.v):setRange(b.dataset.v)}
  for(const b of all('#calBox [data-span]'))b.onclick=()=>{close();setRange(b.dataset.span)}
  if($('#calSpan'))$('#calSpan').onclick=()=>{from='';calendar(month);$('#calBack').focus({preventScroll:true})}
  if($('#calBack'))$('#calBack').onclick=()=>{from=null;calendar(month);$('#calSpan').focus({preventScroll:true})}
 }
 // Alle Jahre und die zwölf Monate eines Jahres
 function overview(y){
  const ds=dated(),years=[...new Set(ds.map(d=>d.day.slice(0,4)))].sort(),mine=ds.filter(d=>d.day.startsWith(y)),by=MON.map((_,i)=>mine.filter(d=>d.day.slice(5,7)===two(i+1))),max=Math.max(0,...by.map(r=>sum(r,'m')))
  show('Monat wählen','<div id="calBox">'+head(years.filter(k=>k<y).at(-1),years.find(k=>k>y),'<button type="button" id="calTitle" tabindex="-1"><b>'+y+'</b><small>'+sumUp(mine)+'</small></button>','y')+
   (years.length>1?'<div class="cal-years" role="group" aria-label="Jahr">'+years.slice().reverse().map(k=>'<button type="button" class="seg" data-year="'+k+'" aria-pressed="'+(k===y)+'">'+k+'</button>').join('')+'</div>':'')+
   '<div class="cal-months cal-swipe">'+by.map((r,i)=>{const t='<b>'+MON[i].slice(0,3)+'</b>'+(r.length?'<i>'+(sum(r,'m')>0?dist(sum(r,'m')):count(r.length))+'</i>':'');return r.length?'<button type="button" class="cal-day l'+level(sum(r,'m'),max)+'" data-i="'+i+'" data-month="'+y+'-'+two(i+1)+'" aria-label="'+esc(MON[i]+' '+y+', '+sumUp(r))+'">'+t+'</button>':'<span class="cal-day is-empty" data-i="'+i+'">'+t+'</span>'}).join('')+'</div>'+
   '<div class="cal-more">'+(from===null?'<button type="button" class="ui-btn ui-btn--secondary" data-span="'+y+'-01-01..'+y+'-12-31">Ganzes Jahr '+y+'</button>':'')+'</div></div>')
  turn(overview);keys('.cal-months',3)
  const chip=$('#calBox .cal-years [aria-pressed=true]');if(chip)chip.parentNode.scrollLeft=chip.offsetLeft-chip.parentNode.clientWidth/2+chip.offsetWidth/2
  for(const b of all('#calBox [data-year]'))b.onclick=()=>{overview(b.dataset.year);$('#calBox [data-year="'+b.dataset.year+'"]').focus({preventScroll:true})}
  for(const b of all('#calBox [data-month]'))b.onclick=()=>{calendar(b.dataset.month);$('#calTitle').focus({preventScroll:true})}
  for(const b of all('#calBox [data-span]'))b.onclick=()=>{close();setRange(b.dataset.span)}
 }
 const _draw=drawMap;drawMap=async function(...a){const out=await _draw.apply(this,a);try{render()}catch(e){console.warn(e)}return out}
})()
