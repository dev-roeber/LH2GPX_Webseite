const $=s=>document.querySelector(s),all=s=>[...document.querySelectorAll(s)],reduce=matchMedia('(prefers-reduced-motion: reduce)')
const paths={
expand:"M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6",folder:"M2 5h8l2 3h10v12H2zM2 11h20",target:"M20 12a8 8 0 1 1-16 0 8 8 0 1 1 16 0ZM12 1v5m0 12v5M1 12h5m12 0h5M12 11v2",
cube:"M12 2 3 7v10l9 5 9-5V7ZM3 7l9 5 9-5M12 12v10",orbit:"M20 5v6h-6M20 11a8 8 0 1 0-1 6",sun:"M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0ZM12 1v2m0 18v2M1 12h2m18 0h2M4 4l2 2m12 12 2 2M4 20l2-2M18 6l2-2",reset:"M4 4v6h6M4 10a8 8 0 1 1 1 7",
mount:'M1 19 9 5l5 8 3-5 6 11ZM6 11l3 2 3-2',
map:'M2 5l7-3 6 3 7-3v17l-7 3-6-3-7 3zM9 2v17M15 5v17',
route:'M8 5a3 3 0 1 1-6 0 3 3 0 1 1 6 0ZM8 5h9a4 4 0 0 1 0 8H7a3 3 0 0 0 0 6h9M22 19a3 3 0 1 1-6 0 3 3 0 1 1 6 0Z',
chart:'M3 21v-8h4v8zM10 21V8h4v13zM17 21V3h4v18Z',
export:'M12 15V2m-5 5 5-5 5 5M7 10H4v12h16V10h-3',
layers:'M2 7l10-5 10 5-10 5zM2 12l10 5 10-5M2 17l10 5 10-5',
calendar:'M3 5h18v16H3zM7 3v4m10-4v4M3 10h18M8 15h2m4 0h2',
menu:'M2 7h20M2 16h20',lock:'M5 10h14v11H5zM8 10V7a4 4 0 0 1 8 0v3M12 14v3',
flight:'M12 12C3 9 9 0 12 2c2 2 1 7 0 10Zm0 0c7-6 12 3 9 5-2 2-7-2-9-5Zm0 0c1 10-9 10-9 6 0-3 6-5 9-6Z',
play:'M6 3v18l15-9Z',pause:'M6 4h3v16H6zm9 0h3v16h-3z',more:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0ZM7 12h.6m4 0h.6m4 0h.6'}
const icon=k=>'<svg aria-hidden="true" viewBox="0 0 24 24" fill="'+(['play','pause'].includes(k)?'currentColor':'none')+'" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="'+paths[k]+'"/></svg>'
all('[data-i]').forEach(i=>i.innerHTML=icon(i.dataset.i))
const dialog=$('dialog')
all('[data-beta]').forEach(b=>b.onclick=()=>dialog.showModal())
$('#close').onclick=()=>dialog.close()
dialog.onclick=e=>{if(e.target===dialog&&e.clientX<dialog.getBoundingClientRect().left)dialog.close()}
const menu=$('#menu')
function toggle(on){$('#links').classList.toggle('open',on);menu.setAttribute('aria-expanded',on)}
menu.onclick=()=>toggle(!$('#links').classList.contains('open'))
document.addEventListener('click',e=>{if(!menu.contains(e.target))toggle(false)})
document.addEventListener('keydown',e=>{if(e.key==='Escape')toggle(false)})
const instructions=[
['Öffne Google Maps auf dem iPhone. Tippe auf dein Profilbild und dann auf „Deine Zeitachse“.','Wähle unter „Standort- und Datenschutzeinstellungen“ den Punkt „Zeitachsendaten exportieren“. Sichere die Datei in der Dateien-App.','Öffne in LH2GPX „Mehr“ und wähle unter „Import“ die Option „Google-Zeitachse · JSON / ZIP“. Wähle die Datei und prüfe das Ergebnis unter „Tage“.'],
['Öffne dein Takeout-Archiv und suche nach Timeline.json, Records.json oder einer monatlichen JSON-Datei der Semantic Location History.','Speichere die JSON-Datei auf dem iPhone. Für einen ZIP-Import sollte das Archiv genau eine erkennbare Zeitachsendatei enthalten.','Wähle unter „Mehr“ im Bereich „Import“ die Google-Zeitachse aus. Öffne deine Datei und prüfe anschließend die erfassten Tage.'],
['Sichere eine GPX-Datei aus deiner Touren-App in der Dateien-App. LH2GPX liest GPX 1.0 und 1.1.','Öffne „Mehr“ und wähle im Bereich „Import“ den GPX-Import. Wähle eine oder mehrere Dateien aus.','Die App prüft die Dateien nacheinander. Öffne nach dem Import „Tage“ und wähle das Datum der Tour.']]
function mark(s,i){all(s).forEach((b,j)=>b.setAttribute('aria-pressed',j===i))}
all('#sources button').forEach((b,i)=>b.onclick=()=>{mark('#sources button',i);$('#steps').innerHTML=instructions[i].map((t,j)=>'<li style="animation-delay:'+j*.06+'s">'+t+'</li>').join('')})
$('#sources button').click()
const stage=$('.stage'),panel=$('#panel'),map=$('#map'),demo=$('#demo'),trail=$('#trail'),lengthOfTrail=trail.getTotalLength(),line=$('#progress')
let frame=0,t=0,last,active=false
line.style.strokeDasharray=lengthOfTrail
line.style.strokeDashoffset=lengthOfTrail
function update(f){let p=trail.getPointAtLength(f*lengthOfTrail);$('#walker').setAttribute('cx',p.x);$('#walker').setAttribute('cy',p.y);line.style.strokeDashoffset=(1-f)*lengthOfTrail;$('.summary strong').textContent=f===1?'Grünsee-Runde':'Demo · '+(12.4*f).toFixed(1).replace('.',',')+' km'}
function label(k,s){demo.innerHTML='<i>'+icon(k)+'</i>'+s}
function stop(){cancelAnimationFrame(frame);active=false;last=null;label('play',t>0&&t<1?'Fortsetzen':t===1?'Erneut abspielen':'Demo starten')}
function tick(now){if(last)t=Math.min(1,t+(now-last)/10500);last=now;update(t);if(t===1)return stop();frame=requestAnimationFrame(tick)}
function focusDemo(){if(innerWidth<=700)stage.scrollIntoView({block:'center'});else $('.hero').scrollIntoView({block:'center'})}
function play(){if(active)return stop();tab(0);focusDemo();if(t===1)t=0;if(reduce.matches){t=1;update(1);return stop()}active=true;label('pause','Pausieren');frame=requestAnimationFrame(tick)}
demo.onclick=play
$('#layers').onclick=()=>$('#layers').setAttribute('aria-pressed',map.classList.toggle('hot'))
const days=['Grünsee-Runde','Waldspaziergang','Am Fluss'],kms=['12,4','4,2','7,8']
function tab(i){
stop();mark('.tabs button',i);map.hidden=i!==0;panel.hidden=i===0
if(!i)return
panel.innerHTML='<h3>'+['','Tage','Statistik','Mehr'][i]+'</h3><p>Beispieldaten</p>'
function option(title,fn){let b=document.createElement('button');b.textContent=title;b.onclick=fn;panel.append(b)}
if(i===1)days.forEach((s,j)=>option((16-j)+'. Juni · '+s,()=>{panel.innerHTML='<h3>'+s+'</h3><p>Beispieltour vom '+(16-j)+'. Juni</p><p>'+kms[j]+' km · '+['3:28','1:05','2:10'][j]+' h</p>';if(!j)option('Tour abspielen',()=>{t=0;play()});option('Alle Tage',()=>tab(1))}))
if(i===2){let chart=document.createElement('div');panel.append(chart);function draw(j){let nums=j?[15,22,18,41,20,24.4]:[0,0,0,7.8,4.2,12.4,0];chart.innerHTML='<div class="bars">'+nums.map(n=>'<b style="height:'+Math.max(1,n/Math.max(...nums)*100)+'%"></b>').join('')+'</div><strong>'+(j?'Jan – Jun · 140,4 km':'11. – 17. Juni · 24,4 km')+'</strong>'}draw(0);option('Woche',()=>draw(0));option('Halbjahr',()=>draw(1))}
if(i===3){option('Import ansehen',()=>$('#anleitung').scrollIntoView());option('Privatzonen ansehen',()=>{all('#datenschutz details')[2].open=true;$('#datenschutz').scrollIntoView()});option('TestFlight',()=>dialog.showModal())}
if(!reduce.matches)panel.animate([{opacity:.4,transform:'translateY(8px)'},{opacity:1,transform:'none'}],{duration:280})
}
;['Karte','Tage','Statistik','Mehr'].forEach((s,i)=>{let b=document.createElement('button');b.innerHTML='<i>'+icon(['map','calendar','chart','more'][i])+'</i>'+s;b.onclick=()=>tab(i);$('.tabs').append(b)})
tab(0)
;['Heatmap ansehen','Tour abspielen','Statistik öffnen','Export erklären'].forEach((s,i)=>{let b=document.createElement('button');b.textContent=s;b.onclick=()=>{if(i===3){const q=all('#faq details')[3];q.open=true;q.scrollIntoView({block:'center'});return}tab(i===2?2:0);focusDemo();if(i===0&&!map.classList.contains('hot'))$('#layers').click();if(i===1){t=0;play()}};all('article')[i].append(b)})
const obs=new IntersectionObserver(entries=>entries.forEach(e=>{if(e.isIntersecting){e.target.classList.add('visible');obs.unobserve(e.target)}}),{threshold:.04})
all('article,.split>div,.split>h2').forEach((el,i)=>{el.classList.add('reveal');el.style.transitionDelay=(i%4)*55+'ms';obs.observe(el)})
stage.onpointermove=e=>{if(reduce.matches||e.pointerType!=='mouse')return;let r=stage.getBoundingClientRect();stage.style.setProperty('--ry',((e.clientX-r.left)/r.width-.5)*8+'deg');stage.style.setProperty('--rx',(.5-(e.clientY-r.top)/r.height)*6+'deg')}
stage.onpointerleave=()=>stage.removeAttribute('style')
addEventListener('scroll',()=>$('.land').style.setProperty('--shift',reduce.matches?'0px':Math.min(42,scrollY*.09)+'px'),{passive:true})
function unfold(on){
 stage.classList.toggle('exploded',on)
 $('#explode').setAttribute('aria-pressed',on)
 $('#explode').setAttribute('aria-label',on?'Kartenebenen zusammenfügen':'Kartenebenen in 3D aufklappen')
}
$('#explode').onclick=()=>unfold(!stage.classList.contains('exploded'))
document.addEventListener('keydown',e=>{if(e.key==='Escape')unfold(false)})
all('.tabs button').forEach(b=>b.addEventListener('click',()=>unfold(false)))
const tiltCards=all('.features article')
tiltCards.forEach(card=>{
 card.onpointermove=e=>{
  if(reduce.matches||e.pointerType!=='mouse')return
  const r=card.getBoundingClientRect()
  card.style.setProperty('--tiltX',((e.clientY-r.top)/r.height-.5)*-10+'deg')
  card.style.setProperty('--tiltY',((e.clientX-r.left)/r.width-.5)*12+'deg')
 }
 card.onpointerleave=()=>{card.style.removeProperty('--tiltX');card.style.removeProperty('--tiltY')}
})
